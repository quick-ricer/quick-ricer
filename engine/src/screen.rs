//! The screen a rice draws on: a small Wayland compositor that keeps its picture in memory.
//!
//! It offers what Quickshell asks for and nothing that needs a graphics card. Programs draw into shared
//! memory, so Mesa renders on the processor and every shader effect still works.

use std::{
    path::PathBuf,
    sync::{Arc, Condvar, Mutex},
    time::{Duration, Instant},
};

use smithay::{
    backend::renderer::utils::{RendererSurfaceStateUserData, on_commit_buffer_handler},
    delegate_compositor, delegate_cursor_shape, delegate_data_device, delegate_fractional_scale, delegate_layer_shell, delegate_output, delegate_presentation, delegate_primary_selection,
    delegate_seat, delegate_shm, delegate_viewporter, delegate_xdg_activation, delegate_xdg_decoration, delegate_xdg_shell,
    desktop::{LayerSurface, PopupKind, PopupManager, WindowSurfaceType, find_popup_root_surface, get_popup_toplevel_coords, layer_map_for_output, utils as desk},
    input::{
        Seat, SeatHandler, SeatState,
        keyboard::{FilterResult, KeyboardHandle, Keycode, XkbConfig},
        pointer::{AxisFrame, ButtonEvent, CursorImageStatus, MotionEvent, PointerHandle},
    },
    output::{Mode, Output, PhysicalProperties, Scale, Subpixel},
    reexports::{
        calloop::{
            EventLoop, Interest, LoopHandle, LoopSignal, PostAction,
            channel::{Channel, Event as ChannelEvent},
            generic::Generic,
            timer::{TimeoutAction, Timer},
        },
        wayland_protocols::xdg::{decoration::zv1::server::zxdg_toplevel_decoration_v1::Mode as Decoration, shell::server::xdg_toplevel},
        wayland_server::{
            Client, Display, DisplayHandle, ListeningSocket, Resource,
            backend::{ClientData, ClientId, DisconnectReason},
            protocol::{wl_buffer::WlBuffer, wl_output::WlOutput, wl_seat::WlSeat, wl_shm, wl_surface::WlSurface},
        },
    },
    utils::{Logical, Point, Rectangle, SERIAL_COUNTER, Serial, Transform},
    wayland::{
        buffer::BufferHandler,
        compositor::{CompositorClientState, CompositorHandler, CompositorState, TraversalAction, add_pre_commit_hook, get_parent, is_sync_subsurface, with_states, with_surface_tree_upward},
        cursor_shape::CursorShapeManagerState,
        fractional_scale::{FractionalScaleHandler, FractionalScaleManagerState},
        output::{OutputHandler, OutputManagerState},
        presentation::PresentationState,
        selection::{
            SelectionHandler,
            data_device::{ClientDndGrabHandler, DataDeviceHandler, DataDeviceState, ServerDndGrabHandler, set_data_device_focus},
            primary_selection::{PrimarySelectionHandler, PrimarySelectionState, set_primary_focus},
        },
        shell::{
            wlr_layer::{KeyboardInteractivity, Layer, LayerSurface as WlrLayerSurface, LayerSurfaceCachedState, LayerSurfaceData, WlrLayerShellHandler, WlrLayerShellState},
            xdg::{
                PopupSurface, PositionerState, ToplevelSurface, XdgPopupSurfaceData, XdgShellHandler, XdgShellState, XdgToplevelSurfaceData,
                decoration::{XdgDecorationHandler, XdgDecorationState},
            },
        },
        shm::{ShmHandler, ShmState, with_buffer_contents},
        tablet_manager::TabletSeatHandler,
        viewporter::ViewporterState,
        xdg_activation::{XdgActivationHandler, XdgActivationState, XdgActivationToken, XdgActivationTokenData},
    },
};

/// The picture is compared and sent in squares of this many pixels.
pub const TILE: usize = 64;
/// The shortest time between two pictures.
const FRAME: Duration = Duration::from_micros(16_600);

/// What a person does to the preview.
#[derive(Debug)]
pub enum Input {
    Move(f64, f64),
    Leave,
    Button(u32, bool),
    Wheel(f64, f64),
    /// A Linux key code, and whether it went down.
    Key(u32, bool),
    /// Everyone stopped looking, so nothing should stay pressed.
    Release,
}

/// The newest picture. Readers remember the version they have and take only the squares that changed since.
pub struct Picture {
    pub width: usize,
    pub height: usize,
    /// Red, green, blue and alpha for every pixel.
    pub pixels: Vec<u8>,
    pub tiles: Vec<u64>,
    pub version: u64,
    pub cursor: String,
    /// The pretend hardware as JSON.
    pub hardware: String,
    pub events: Events,
    pub closed: bool,
}

/// What the rice printed and tried to run, as messages for the page. Old ones are dropped.
#[derive(Default)]
pub struct Events {
    list: std::collections::VecDeque<String>,
    dropped: usize,
}
impl Events {
    fn push(&mut self, event: String) {
        self.list.push_back(event);
        if self.list.len() > 2000 {
            self.list.pop_front();
            self.dropped += 1;
        }
    }
    pub fn since(&self, seen: usize) -> impl Iterator<Item = &String> {
        self.list.iter().skip(seen.saturating_sub(self.dropped))
    }
    pub fn end(&self) -> usize {
        self.dropped + self.list.len()
    }
}

pub struct Shared {
    pub picture: Mutex<Picture>,
    pub changed: Condvar,
}

impl Shared {
    pub fn new(width: usize, height: usize) -> Arc<Self> {
        let tiles = width.div_ceil(TILE) * height.div_ceil(TILE);
        Arc::new(Self {
            picture: Mutex::new(Picture {
                width,
                height,
                pixels: vec![0; width * height * 4],
                tiles: vec![0; tiles],
                version: 0,
                cursor: "default".into(),
                hardware: String::new(),
                events: Events::default(),
                closed: false,
            }),
            changed: Condvar::new(),
        })
    }

    pub fn tell(&self, event: serde_json::Value) {
        self.picture.lock().unwrap().events.push(event.to_string());
        self.changed.notify_all();
    }

    pub fn hardware(&self, now: String) {
        self.picture.lock().unwrap().hardware = now;
        self.changed.notify_all();
    }

    pub fn close(&self) {
        self.picture.lock().unwrap().closed = true;
        self.changed.notify_all();
    }
}

struct State {
    display: DisplayHandle,
    compositor: CompositorState,
    xdg: XdgShellState,
    layers: WlrLayerShellState,
    shm: ShmState,
    seats: SeatState<Self>,
    data: DataDeviceState,
    primary: PrimarySelectionState,
    activation: XdgActivationState,
    popups: PopupManager,
    windows: Vec<(ToplevelSurface, Point<i32, Logical>)>,
    /// Popups that want to close when something else is clicked.
    grabbing: Vec<PopupSurface>,
    output: Output,
    _seat: Seat<Self>,
    pointer: PointerHandle<Self>,
    keyboard: KeyboardHandle<Self>,
    began: Instant,
    shared: Arc<Shared>,
    background: u32,
    /// The picture being put together, and the one before it.
    canvas: Vec<u32>,
    last: Vec<u32>,
    dirty: bool,
    /// Whether the next picture is already planned.
    planned: bool,
    drawn: Instant,
    handle: LoopHandle<'static, State>,
}

#[derive(Default)]
struct Guest {
    compositor: CompositorClientState,
}
impl ClientData for Guest {
    fn initialized(&self, _: ClientId) {}
    fn disconnected(&self, _: ClientId, _: DisconnectReason) {}
}

/// Runs the screen on a socket at `path`, until the signal handed to `ready` is stopped.
pub fn run(shared: Arc<Shared>, background: u32, path: PathBuf, input: Channel<Input>, ready: impl FnOnce(LoopSignal)) -> Result<(), Box<dyn std::error::Error>> {
    let mut events: EventLoop<'static, State> = EventLoop::try_new()?;
    let display: Display<State> = Display::new()?;
    let dh = display.handle();
    let (width, height) = {
        let p = shared.picture.lock().unwrap();
        (p.width, p.height)
    };

    let mut seats = SeatState::new();
    let mut seat = seats.new_wl_seat(&dh, "seat0");
    let keyboard = seat.add_keyboard(XkbConfig::default(), 400, 30)?;
    let pointer = seat.add_pointer();
    let output = Output::new(
        "QUICK-1".into(),
        PhysicalProperties {
            size: (width as i32 / 4, height as i32 / 4).into(),
            subpixel: Subpixel::Unknown,
            make: "quick-ricer".into(),
            model: "Preview".into(),
        },
    );
    let mode = Mode {
        size: (width as i32, height as i32).into(),
        refresh: 60_000,
    };
    output.create_global::<State>(&dh);
    output.change_current_state(Some(mode), Some(Transform::Normal), Some(Scale::Integer(1)), Some((0, 0).into()));
    output.set_preferred(mode);

    // These only have to exist. Smithay answers for them.
    OutputManagerState::new_with_xdg_output::<State>(&dh);
    ViewporterState::new::<State>(&dh);
    FractionalScaleManagerState::new::<State>(&dh);
    PresentationState::new::<State>(&dh, 1);
    CursorShapeManagerState::new::<State>(&dh);
    XdgDecorationState::new::<State>(&dh);

    let mut state = State {
        compositor: CompositorState::new::<State>(&dh),
        xdg: XdgShellState::new::<State>(&dh),
        layers: WlrLayerShellState::new::<State>(&dh),
        shm: ShmState::new::<State>(&dh, []),
        data: DataDeviceState::new::<State>(&dh),
        primary: PrimarySelectionState::new::<State>(&dh),
        activation: XdgActivationState::new::<State>(&dh),
        popups: PopupManager::default(),
        windows: vec![],
        grabbing: vec![],
        display: dh.clone(),
        began: Instant::now(),
        canvas: vec![background; width * height],
        last: vec![!background; width * height],
        dirty: true,
        planned: false,
        drawn: Instant::now(),
        handle: events.handle(),
        seats,
        _seat: seat,
        output,
        pointer,
        keyboard,
        shared,
        background,
    };

    let handle = events.handle();
    let socket = ListeningSocket::bind_absolute(path)?;
    handle.insert_source(Generic::new(socket, Interest::READ, smithay::reexports::calloop::Mode::Level), |_, socket, state| {
        while let Some(stream) = socket.accept()? {
            if let Err(error) = state.display.insert_client(stream, Arc::new(Guest::default())) {
                eprintln!("A program could not connect: {error}");
            }
        }
        Ok(PostAction::Continue)
    })?;
    handle.insert_source(Generic::new(display, Interest::READ, smithay::reexports::calloop::Mode::Level), |_, display, state| {
        // SAFETY: the display lives as long as the loop.
        unsafe { display.get_mut().dispatch_clients(state)? };
        Ok(PostAction::Continue)
    })?;
    handle.insert_source(input, |event, _, state| {
        if let ChannelEvent::Msg(input) = event {
            state.input(input);
        }
    })?;
    ready(events.get_signal());
    events.run(None, &mut state, |state| {
        state.plan();
        state.popups.cleanup();
        let _ = state.display.flush_clients();
    })?;
    Ok(())
}

impl State {
    fn time(&self) -> u32 {
        self.began.elapsed().as_millis() as u32
    }

    /// Draws soon if anything changed, but not more often than the screen could show.
    fn plan(&mut self) {
        if !self.dirty || self.planned {
            return;
        }
        self.planned = true;
        let wait = FRAME.saturating_sub(self.drawn.elapsed());
        let timer = Timer::from_duration(wait);
        let _ = self.handle.insert_source(timer, |_, _, state| {
            state.planned = false;
            state.draw();
            TimeoutAction::Drop
        });
    }

    fn draw(&mut self) {
        self.dirty = false;
        self.drawn = Instant::now();
        self.canvas.fill(self.background);
        let mut canvas = std::mem::take(&mut self.canvas);
        let size = self.output.current_mode().unwrap().size;
        let mut shown: Vec<WlSurface> = vec![];
        for (surface, at) in self.stack() {
            paint_tree(&surface, at, &mut canvas, size.w as usize);
            shown.push(surface);
        }
        self.canvas = canvas;
        self.publish();
        // Now programs may draw their next picture.
        let (time, output) = (self.began.elapsed(), self.output.clone());
        for surface in shown {
            desk::send_frames_surface_tree(&surface, &output, time, None, |_, _| Some(output.clone()));
        }
    }

    /// Every top surface, from the back to the front, with popups above their owner.
    fn stack(&self) -> Vec<(WlSurface, Point<i32, Logical>)> {
        let mut all = vec![];
        let mut add = |surface: &WlSurface, at: Point<i32, Logical>, offset: Point<i32, Logical>| {
            all.push((surface.clone(), at));
            let popups: Vec<_> = PopupManager::popups_for_surface(surface).collect();
            for (popup, place) in popups.into_iter().rev() {
                all.push((popup.wl_surface().clone(), at + offset + place - popup.geometry().loc));
            }
        };
        let map = layer_map_for_output(&self.output);
        for layer in [Layer::Background, Layer::Bottom] {
            for l in map.layers_on(layer) {
                add(l.wl_surface(), map.layer_geometry(l).unwrap_or_default().loc, (0, 0).into());
            }
        }
        for (window, at) in &self.windows {
            add(window.wl_surface(), *at, (0, 0).into());
        }
        for layer in [Layer::Top, Layer::Overlay] {
            for l in map.layers_on(layer) {
                add(l.wl_surface(), map.layer_geometry(l).unwrap_or_default().loc, (0, 0).into());
            }
        }
        all
    }

    /// Hands over the squares that differ from the last picture.
    fn publish(&mut self) {
        let mut picture = self.shared.picture.lock().unwrap();
        let (width, height) = (picture.width, picture.height);
        let across = width.div_ceil(TILE);
        let next = picture.version + 1;
        let mut any = false;
        for ty in 0..height.div_ceil(TILE) {
            for tx in 0..across {
                let (x, w) = (tx * TILE, TILE.min(width - tx * TILE));
                let rows = ty * TILE..(ty * TILE + TILE).min(height);
                if rows.clone().all(|y| self.canvas[y * width + x..][..w] == self.last[y * width + x..][..w]) {
                    continue;
                }
                any = true;
                picture.tiles[ty * across + tx] = next;
                for y in rows {
                    let from = &self.canvas[y * width + x..][..w];
                    for (to, &p) in picture.pixels[(y * width + x) * 4..][..w * 4].chunks_exact_mut(4).zip(from) {
                        to.copy_from_slice(&[(p >> 16) as u8, (p >> 8) as u8, p as u8, 255]);
                    }
                    self.last[y * width + x..][..w].copy_from_slice(from);
                }
            }
        }
        if any {
            picture.version = next;
            drop(picture);
            self.shared.changed.notify_all();
        }
    }

    fn under(&self, at: Point<f64, Logical>) -> Option<(WlSurface, Point<f64, Logical>)> {
        self.stack()
            .into_iter()
            .rev()
            .find_map(|(surface, place)| desk::under_from_surface_tree(&surface, at, place, WindowSurfaceType::ALL))
            .map(|(s, p)| (s, p.to_f64()))
    }

    fn input(&mut self, input: Input) {
        let (serial, time) = (SERIAL_COUNTER.next_serial(), self.time());
        let pointer = self.pointer.clone();
        match input {
            Input::Move(x, y) => {
                let location = Point::from((x, y));
                let focus = self.under(location);
                pointer.motion(self, focus, &MotionEvent { location, serial, time });
                pointer.frame(self);
            }
            Input::Leave => {
                pointer.motion(
                    self,
                    None,
                    &MotionEvent {
                        location: (-1.0, -1.0).into(),
                        serial,
                        time,
                    },
                );
                pointer.frame(self);
            }
            Input::Button(button, down) => {
                if down {
                    self.pressed(serial);
                }
                let state = if down {
                    smithay::backend::input::ButtonState::Pressed
                } else {
                    smithay::backend::input::ButtonState::Released
                };
                pointer.button(self, &ButtonEvent { button, state, serial, time });
                pointer.frame(self);
            }
            Input::Wheel(x, y) => {
                use smithay::backend::input::{Axis, AxisSource};
                let mut frame = AxisFrame::new(time).source(AxisSource::Wheel);
                for (axis, amount) in [(Axis::Horizontal, x), (Axis::Vertical, y)] {
                    if amount != 0.0 {
                        // Browsers count pixels, about 100 for one notch. Wayland has 120 steps and 15 units.
                        frame = frame.value(axis, amount * 0.15).v120(axis, (amount * 1.2) as i32);
                    }
                }
                pointer.axis(self, frame);
                pointer.frame(self);
            }
            Input::Key(code, down) => self.key(code, down),
            Input::Release => {
                for code in self.keyboard.pressed_keys() {
                    self.key(code.raw() - 8, false);
                }
            }
        }
    }

    fn key(&mut self, code: u32, down: bool) {
        let (serial, time) = (SERIAL_COUNTER.next_serial(), self.time());
        let state = if down {
            smithay::backend::input::KeyState::Pressed
        } else {
            smithay::backend::input::KeyState::Released
        };
        let keyboard = self.keyboard.clone();
        keyboard.input::<(), _>(self, Keycode::new(code + 8), state, serial, time, |_, _, _| FilterResult::Forward);
    }

    /// A click gives the keyboard to what is under it, and closes menus it is outside of.
    fn pressed(&mut self, serial: Serial) {
        let under = self.under(self.pointer.current_location()).map(|(s, _)| root(&s));
        let popup = under.as_ref().and_then(|s| self.popups.find_popup(s));
        if popup.is_none() {
            for popup in self.grabbing.drain(..).filter(|p| p.alive()) {
                popup.send_popup_done();
            }
        }
        let owner = popup.and_then(|p| find_popup_root_surface(&p).ok()).or(under);
        let focus = owner.filter(|s| {
            if self.windows.iter().any(|(w, _)| w.wl_surface() == s) {
                return true;
            }
            layer_map_for_output(&self.output)
                .layer_for_surface(s, WindowSurfaceType::TOPLEVEL)
                .is_some_and(|l| l.can_receive_keyboard_focus())
        });
        if focus.is_none() && self.exclusive().is_some() {
            return;
        }
        let keyboard = self.keyboard.clone();
        keyboard.set_focus(self, focus, serial);
    }

    /// The front surface that insists on having the keyboard.
    fn exclusive(&self) -> Option<WlSurface> {
        let map = layer_map_for_output(&self.output);
        [Layer::Overlay, Layer::Top].into_iter().find_map(|layer| {
            map.layers_on(layer)
                .rev()
                .find(|l| l.cached_state().keyboard_interactivity == KeyboardInteractivity::Exclusive)
                .map(|l| l.wl_surface().clone())
        })
    }

    fn place(&self, popup: &PopupSurface, positioner: PositionerState) {
        let kind = PopupKind::Xdg(popup.clone());
        let Ok(owner) = find_popup_root_surface(&kind) else { return };
        let at = self.stack().into_iter().find(|(s, _)| *s == owner).map(|(_, at)| at).unwrap_or_default();
        let mut room = Rectangle::from_size(self.output.current_mode().unwrap().size.to_logical(1));
        room.loc -= at + get_popup_toplevel_coords(&kind);
        popup.with_pending_state(|state| state.geometry = positioner.get_unconstrained_geometry(room));
    }
}

fn root(surface: &WlSurface) -> WlSurface {
    let mut surface = surface.clone();
    while let Some(parent) = get_parent(&surface) {
        surface = parent;
    }
    surface
}

/// Draws a surface and everything attached to it.
fn paint_tree(surface: &WlSurface, at: Point<i32, Logical>, canvas: &mut [u32], width: usize) {
    with_surface_tree_upward(
        surface,
        at,
        |_, states, at| {
            let view = states.data_map.get::<RendererSurfaceStateUserData>().and_then(|s| s.lock().unwrap().view());
            view.map_or(TraversalAction::SkipChildren, |v| TraversalAction::DoChildren(*at + v.offset))
        },
        |_, states, at| {
            let Some(data) = states.data_map.get::<RendererSurfaceStateUserData>() else { return };
            let data = data.lock().unwrap();
            let (Some(view), Some(buffer)) = (data.view(), data.buffer()) else { return };
            let scale = data.buffer_scale() as f64;
            let at = *at + view.offset;
            let _ = with_buffer_contents(buffer, |start, length, info| {
                let solid = info.format == wl_shm::Format::Xrgb8888;
                if !solid && info.format != wl_shm::Format::Argb8888 {
                    return;
                }
                let (bw, bh, stride) = (info.width as usize, info.height as usize, info.stride as usize);
                if info.offset < 0 || info.offset as usize + stride * bh > length || stride < bw * 4 {
                    return;
                }
                let height = canvas.len() / width;
                let (dw, dh) = (view.dst.w.max(1) as f64, view.dst.h.max(1) as f64);
                let (sx, sy) = (view.src.size.w * scale / dw, view.src.size.h * scale / dh);
                let (ox, oy) = (view.src.loc.x * scale, view.src.loc.y * scale);
                let left = at.x.max(0) as usize;
                let right = ((at.x + view.dst.w).max(0) as usize).min(width);
                if left >= right {
                    return;
                }
                let plain = sx == 1.0 && sy == 1.0 && ox.fract() == 0.0;
                for y in at.y.max(0) as usize..((at.y + view.dst.h).max(0) as usize).min(height) {
                    let row = ((y as i32 - at.y) as f64 * sy + oy) as usize;
                    if row >= bh {
                        break;
                    }
                    // SAFETY: the row was checked to lie inside the pool. A program may write to it at any
                    // time, so pixels are read one by one and never borrowed.
                    let line = unsafe { start.add(info.offset as usize + row * stride) }.cast::<u32>();
                    let first = (left as i32 - at.x) as f64;
                    for (n, to) in canvas[y * width + left..y * width + right].iter_mut().enumerate() {
                        let column = if plain { first as usize + ox as usize + n } else { ((first + n as f64) * sx + ox) as usize };
                        if column >= bw {
                            break;
                        }
                        let p = unsafe { line.add(column).read_unaligned() };
                        *to = if solid { p | 0xff00_0000 } else { over(p, *to) };
                    }
                }
            });
        },
        |_, _, _| true,
    );
}

/// Lays a pixel over another. Colors are already multiplied by their alpha.
#[inline(always)]
fn over(top: u32, below: u32) -> u32 {
    let clear = 255 - (top >> 24);
    if clear == 0 {
        return top;
    }
    if clear == 255 && top == 0 {
        return below;
    }
    // Two channels at a time, rounded the way (x * a + 127) / 255 would be.
    let mix = |v: u32| {
        let t = v * clear + 0x0080_0080;
        ((t + ((t >> 8) & 0x00ff_00ff)) >> 8) & 0x00ff_00ff
    };
    top.wrapping_add(mix(below & 0x00ff_00ff)).wrapping_add(mix((below >> 8) & 0x00ff_00ff) << 8)
}

// ---- what programs ask for

impl CompositorHandler for State {
    fn compositor_state(&mut self) -> &mut CompositorState {
        &mut self.compositor
    }
    fn client_compositor_state<'a>(&self, client: &'a Client) -> &'a CompositorClientState {
        &client.get_data::<Guest>().unwrap().compositor
    }
    fn new_surface(&mut self, surface: &WlSurface) {
        // Qt sends one more update after it closed a panel. By then Smithay 0.7 has forgotten the panel's size,
        // takes the update for a new panel without one, and ends the connection. This comes before its check.
        add_pre_commit_hook::<Self, _>(surface, |state, _, surface| {
            let panel = with_states(surface, |s| s.data_map.get::<LayerSurfaceData>().is_some());
            if panel && !state.layers.layer_surfaces().any(|l| l.wl_surface() == surface) {
                with_states(surface, |s| s.cached_state.get::<LayerSurfaceCachedState>().pending().size = (1, 1).into());
            }
        });
    }
    fn commit(&mut self, surface: &WlSurface) {
        on_commit_buffer_handler::<Self>(surface);
        self.popups.commit(surface);
        self.dirty = true;
        if is_sync_subsurface(surface) {
            return;
        }
        // The first commit is a question: how big may I be?
        if let Some((window, _)) = self.windows.iter().find(|(w, _)| w.wl_surface() == surface) {
            let sent = with_states(surface, |s| s.data_map.get::<XdgToplevelSurfaceData>().unwrap().lock().unwrap().initial_configure_sent);
            if !sent {
                window.send_configure();
            }
            let screen = self.output.current_mode().unwrap().size;
            let size = desk::bbox_from_surface_tree(surface, (0, 0)).size;
            if let Some((_, at)) = self.windows.iter_mut().find(|(w, _)| w.wl_surface() == surface) {
                *at = (((screen.w - size.w) / 2).max(0), ((screen.h - size.h) / 2).max(0)).into();
            }
            return;
        }
        if let Some(PopupKind::Xdg(popup)) = self.popups.find_popup(surface) {
            let sent = with_states(surface, |s| s.data_map.get::<XdgPopupSurfaceData>().unwrap().lock().unwrap().initial_configure_sent);
            if !sent {
                let _ = popup.send_configure();
            }
            return;
        }
        let mut map = layer_map_for_output(&self.output);
        let Some(layer) = map.layer_for_surface(surface, WindowSurfaceType::TOPLEVEL).cloned() else {
            return;
        };
        let sent = with_states(surface, |s| s.data_map.get::<LayerSurfaceData>().unwrap().lock().unwrap().initial_configure_sent);
        map.arrange();
        if !sent {
            layer.layer_surface().send_configure();
        }
        drop(map);
        let front = self.exclusive();
        if front.is_some() && front != self.keyboard.current_focus() {
            let keyboard = self.keyboard.clone();
            keyboard.set_focus(self, front, SERIAL_COUNTER.next_serial());
        }
    }
}

impl BufferHandler for State {
    fn buffer_destroyed(&mut self, _: &WlBuffer) {}
}
impl ShmHandler for State {
    fn shm_state(&self) -> &ShmState {
        &self.shm
    }
}
impl OutputHandler for State {}
impl FractionalScaleHandler for State {}
impl TabletSeatHandler for State {}

impl WlrLayerShellHandler for State {
    fn shell_state(&mut self) -> &mut WlrLayerShellState {
        &mut self.layers
    }
    fn new_layer_surface(&mut self, surface: WlrLayerSurface, _: Option<WlOutput>, _: Layer, namespace: String) {
        let _ = layer_map_for_output(&self.output).map_layer(&LayerSurface::new(surface, namespace));
    }
    fn new_popup(&mut self, _: WlrLayerSurface, popup: PopupSurface) {
        // The owner was unknown when the popup was made, so it is placed now.
        let positioner = popup.with_pending_state(|state| state.positioner);
        self.place(&popup, positioner);
        let _ = self.popups.track_popup(PopupKind::Xdg(popup));
    }
    fn layer_destroyed(&mut self, surface: WlrLayerSurface) {
        let mut map = layer_map_for_output(&self.output);
        let gone = map.layers().find(|l| l.layer_surface() == &surface).cloned();
        if let Some(layer) = gone {
            map.unmap_layer(&layer);
        }
        self.dirty = true;
    }
}

impl XdgShellHandler for State {
    fn xdg_shell_state(&mut self) -> &mut XdgShellState {
        &mut self.xdg
    }
    fn new_toplevel(&mut self, surface: ToplevelSurface) {
        surface.with_pending_state(|state| state.states.set(xdg_toplevel::State::Activated));
        self.windows.push((surface, (0, 0).into()));
    }
    fn toplevel_destroyed(&mut self, surface: ToplevelSurface) {
        self.windows.retain(|(w, _)| *w != surface);
        self.dirty = true;
    }
    fn new_popup(&mut self, popup: PopupSurface, positioner: PositionerState) {
        popup.with_pending_state(|state| {
            state.positioner = positioner;
            state.geometry = positioner.get_geometry();
        });
        self.place(&popup, positioner);
        let _ = self.popups.track_popup(PopupKind::Xdg(popup));
    }
    fn popup_destroyed(&mut self, _: PopupSurface) {
        self.dirty = true;
    }
    fn grab(&mut self, popup: PopupSurface, _: WlSeat, _: Serial) {
        self.grabbing.push(popup);
    }
    fn reposition_request(&mut self, popup: PopupSurface, positioner: PositionerState, token: u32) {
        popup.with_pending_state(|state| state.positioner = positioner);
        self.place(&popup, positioner);
        popup.send_repositioned(token);
    }
}

impl XdgDecorationHandler for State {
    fn new_decoration(&mut self, window: ToplevelSurface) {
        window.with_pending_state(|state| state.decoration_mode = Some(Decoration::ServerSide));
    }
    fn request_mode(&mut self, window: ToplevelSurface, _: Decoration) {
        window.send_configure();
    }
    fn unset_mode(&mut self, window: ToplevelSurface) {
        window.send_configure();
    }
}

impl SeatHandler for State {
    type KeyboardFocus = WlSurface;
    type PointerFocus = WlSurface;
    type TouchFocus = WlSurface;
    fn seat_state(&mut self) -> &mut SeatState<Self> {
        &mut self.seats
    }
    fn focus_changed(&mut self, seat: &Seat<Self>, focused: Option<&WlSurface>) {
        let client = focused.and_then(|s| self.display.get_client(s.id()).ok());
        set_data_device_focus(&self.display, seat, client.clone());
        set_primary_focus(&self.display, seat, client);
    }
    fn cursor_image(&mut self, _: &Seat<Self>, image: CursorImageStatus) {
        // Browsers use the same names.
        let name = match image {
            CursorImageStatus::Named(icon) => icon.name(),
            CursorImageStatus::Hidden => "none",
            CursorImageStatus::Surface(_) => "default",
        };
        let mut picture = self.shared.picture.lock().unwrap();
        if picture.cursor != name {
            picture.cursor = name.into();
            drop(picture);
            self.shared.changed.notify_all();
        }
    }
}

impl SelectionHandler for State {
    type SelectionUserData = ();
}
impl ClientDndGrabHandler for State {}
impl ServerDndGrabHandler for State {}
impl DataDeviceHandler for State {
    fn data_device_state(&self) -> &DataDeviceState {
        &self.data
    }
}
impl PrimarySelectionHandler for State {
    fn primary_selection_state(&self) -> &PrimarySelectionState {
        &self.primary
    }
}
impl XdgActivationHandler for State {
    fn activation_state(&mut self) -> &mut XdgActivationState {
        &mut self.activation
    }
    fn request_activation(&mut self, _: XdgActivationToken, _: XdgActivationTokenData, _: WlSurface) {}
}

delegate_compositor!(State);
delegate_shm!(State);
delegate_output!(State);
delegate_seat!(State);
delegate_layer_shell!(State);
delegate_xdg_shell!(State);
delegate_xdg_decoration!(State);
delegate_xdg_activation!(State);
delegate_data_device!(State);
delegate_primary_selection!(State);
delegate_viewporter!(State);
delegate_fractional_scale!(State);
delegate_presentation!(State);
delegate_cursor_shape!(State);

#[cfg(test)]
mod tests {
    use super::over;

    #[test]
    fn pixels_blend() {
        assert_eq!(over(0xff10_2030, 0xffff_ffff), 0xff10_2030, "a solid pixel hides what is below");
        assert_eq!(over(0, 0xff12_3456), 0xff12_3456, "an empty one shows it");
        // Half black over white, give or take a rounding step.
        let grey = over(0x8000_0000, 0xffff_ffff);
        assert_eq!(grey >> 24, 0xff);
        assert!((126..=128).contains(&(grey & 0xff)), "{grey:x}");
        // Nothing overflows into its neighbor.
        for alpha in 0..=255u32 {
            let p = over(alpha << 24 | alpha << 16 | alpha << 8 | alpha, 0xffff_ffff);
            assert_eq!(p, 0xffff_ffff, "white over white at {alpha}");
        }
    }
}

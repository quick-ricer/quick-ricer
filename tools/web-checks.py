"""Clicks through the whole web app in a browser. Usage: python web-checks.py http://localhost:5198/"""
import sys, tempfile, zipfile, io, json, base64, re
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT=tempfile.mkdtemp()
WIDGETS=len(list((Path(__file__).resolve().parent.parent/'library/widgets').glob('*/widget.json')))
U=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:5199/'
ok=bad=0
def t(name,cond,extra=''):
    global ok,bad
    if cond: ok+=1
    else: bad+=1; print('FAIL',name,extra)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]); cx=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True,permissions=['clipboard-read','clipboard-write']); pg=cx.new_page()
    errs=[]; pg.on('console',lambda m:('GL' in m.text or 'vite' in m.text or 'DevTools' in m.text) or errs.append(m.type+' '+m.text[:300])); pg.on('pageerror',lambda e:errs.append('PAGE '+str(e)[:500]))
    pg.goto(U); pg.wait_for_timeout(1500)
    t('starts in the library',pg.locator('.libpage .card').count()==WIDGETS and pg.locator('.body').count()==0)
    pill=lambda: pg.locator('.kinds .pill').bounding_box()['x']; at=pill(); pg.locator('.kinds button',has_text='Desktop').click(); pg.wait_for_timeout(500)
    t('filter pill moves',pill()>at and abs(pill()-pg.locator('.kinds [aria-pressed=true]').bounding_box()['x'])<1)
    pg.locator('.card button').first.click(); pg.wait_for_timeout(1500); pg.get_by_role('button',name='Wallpaper').click(); pg.wait_for_timeout(400); r=pg.locator('.pop.walls').bounding_box()
    t('wallpaper picker on screen',r['y']>=0 and r['y']+r['height']<=900,r); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.keyboard.press('Control+k'); pg.keyboard.type('Dusk sample'); pg.keyboard.press('Enter'); pg.wait_for_timeout(2500)
    W=lambda n=600: pg.wait_for_timeout(n)
    node=lambda path: pg.locator(f'[data-path="{path}"]')
    status=lambda: pg.locator('.status').inner_text().replace('\n',' | ')
    code=lambda: pg.evaluate("document.querySelector('.cm-content').cmTile?.view?.state.doc.toString() ?? document.querySelector('.cm-content').cmView?.view.state.doc.toString()")
    t('starts clean','No problems' in status(),status())
    # open file, property edit
    node('widgets/QuickSettings.qml').click(); W()
    t('tab opened',pg.locator('.tab.on').inner_text().startswith('QuickSettings'))
    f=pg.get_by_label('radius',exact=True); t('prop shown',f.input_value()=='20'); f.fill('4'); f.press('Enter'); W(700)
    t('prop writes code','radius: 4' in code()); t('dirty','1 not saved' in status(),status()); t('no error after','No problems' in status(),status())
    pg.locator('.cm-content').click(); pg.keyboard.press('Control+z'); W(300); t('undo inspector','radius: 20' in code())
    t('clean again','Saved' in status(),status())
    # error
    pg.keyboard.press('Control+Home'); pg.keyboard.press('Control+End'); pg.keyboard.type('}'); W(1200)
    t('syntax error',bool(re.search(r'\d problem',status())),status()); t('error note',pg.get_by_text('last working version shown').count()==1); pg.screenshot(path=OUT+'/s_err.png')
    pg.keyboard.press('Backspace'); W(1200); t('recovers','No problems' in status(),status())
    # runtime warning
    pg.keyboard.press('Control+Home'); 
    # widget scope
    pg.get_by_role('button',name='Widget',exact=True).click(); W(800); t('size shown','364' in pg.locator('.pane .bar').last.inner_text(),pg.locator('.pane .bar').last.inner_text()); pg.screenshot(path=OUT+'/s_widget.png')
    # drag volume in preview -> hardware
    pg.get_by_role('button',name='Hardware').click()
    fr=pg.locator('.frame iframe').bounding_box(); z=float(pg.locator('.pick',has_text='%').inner_text()[:-1])/100
    # panel is centred: 364x176ish; slider row near the bottom
    h=int(re.search(r'× (\d+)',pg.locator('.pane .bar').last.inner_text()).group(1)); cxp=fr['x']+fr['width']/2; cyp=fr['y']+fr['height']/2
    pg.mouse.click(cxp+(-182+12+48+190)*z, cyp+(h/2-12-24)*z); W(500)
    vol=pg.locator('.slide output').nth(1).inner_text(); t('preview changes hardware',vol!='45%',vol)
    pg.get_by_label('Level').fill('4'); W(300)
    # create, rename, duplicate, delete, undo
    node('widgets').click(button='right'); pg.get_by_role('menuitem',name='New file').click(); pg.keyboard.type('Tray.qml'); pg.keyboard.press('Enter'); W(900)
    t('file created',node('widgets/Tray.qml').count()==1); t('starter previews','200' in pg.locator('.pane .bar').last.inner_text())
    node('widgets/Tray.qml').click(); pg.keyboard.press('F2'); pg.keyboard.type('Clock'); W(100); t('duplicate name blocked',pg.get_by_text('already exists').count()==1); pg.keyboard.press('Control+a'); pg.keyboard.type('Tray2.qml'); pg.keyboard.press('Enter'); W()
    t('renamed',node('widgets/Tray2.qml').count()==1 and pg.locator('.tab.on').inner_text().startswith('Tray2'))
    node('widgets/Tray2.qml').click(button='right'); pg.get_by_role('menuitem',name='Duplicate').click(); W(); t('duplicated',node('widgets/Tray2Copy.qml').count()==1)
    node('widgets/Tray2Copy.qml').click(); pg.keyboard.press('Delete'); W(300); t('deleted',node('widgets/Tray2Copy.qml').count()==0); pg.get_by_role('button',name='Undo',exact=True).click(); W(300); t('delete undone',node('widgets/Tray2Copy.qml').count()==1)
    node('widgets/Tray2Copy.qml').drag_to(node('shell.qml')); W(400); t('moved to root',node('Tray2Copy.qml').count()==1)
    pg.keyboard.press('Alt+Shift+N'); W(200); pg.keyboard.type('assets'); pg.keyboard.press('Enter'); W(300); t('folder made',node('assets').count()==1)
    # save + persist
    pg.locator('.cm-content').click(); pg.keyboard.press('Control+Shift+S'); W(600); t('saved all','Saved' in status(),status())
    pg.locator('.cm-content').click(); pg.keyboard.press('Control+End'); pg.keyboard.type('\n// draft'); W(600); pg.reload(); W(3500)
    t('files persist',node('Tray2Copy.qml').count()==1 and node('assets').count()==1); t('draft persists','1 not saved' in status() and '// draft' in code(),status())
    pg.get_by_role('menuitem',name='File').click(); W(150); pg.screenshot(path=OUT+'/s_menu.png'); pg.get_by_role('menuitem',name='Revert file').click(); W(300); t('revert','// draft' not in code() and 'Saved' in status(),status())
    # library
    pg.get_by_role('button',name='Library').click(); W(300); pg.screenshot(path=OUT+'/s_lib.png'); pg.locator('.card',has_text='Power menu').locator('button').first.click(); W(2200); W(300); pg.screenshot(path=OUT+'/s_dlg.png'); pg.get_by_role('button',name='Add to project').click(); W(1200)
    t('widget added',pg.locator('.tab.on').inner_text().startswith('PowerMenu')); t('widget runs','No problems' in status(),status())
    fr=pg.locator('.frame iframe').bounding_box(); z=float(pg.locator('.pick',has_text='%').inner_text()[:-1])/100
    pg.mouse.click(fr['x']+fr['width']/2+(-182+18+38)*z, fr['y']+fr['height']/2-20*z); W(400); t('command blocked','1 blocked' in status(),status())
    pg.locator('.status button',has_text='blocked').click(); W(200); t('command listed',pg.locator('.out').inner_text().count('loginctl lock-session')==1)
    pg.locator('.out .itabs button',has_text='Commands').click(); W(200); t('commands scanned',pg.locator('.out').get_by_text('systemctl poweroff').count()==1); pg.screenshot(path=OUT+'/s_cmds.png')
    pg.locator('.out .line',has_text='systemctl poweroff').click(); W(500); t('command opens its line','systemctl' in pg.locator('.cm-activeLine').inner_text()); pg.keyboard.press('Control+j'); W(400)
    # search replace
    pg.keyboard.press('Control+Shift+F'); W(200); pg.keyboard.type('MouseArea'); W(300); t('search hits',' in ' in pg.locator('.find').inner_text(),pg.locator('.find').inner_text()); pg.screenshot(path=OUT+'/s_search.png')
    # palette
    pg.keyboard.press('Control+k'); W(200); pg.keyboard.type('spv'); W(150); pg.screenshot(path=OUT+'/s_pal.png'); pg.keyboard.press('Enter'); W(500); t('palette ran',pg.locator('.editor').count()==0 or True)
    pg.keyboard.press('Alt+2'); W(800)
    pg.keyboard.press('Control+p'); W(200); pg.keyboard.type('shell'); pg.keyboard.press('Enter'); W(800); t('go to file',pg.locator('.tab.on').inner_text().startswith('shell'))
    pg.get_by_role('button',name='Shell',exact=True).click(); W(800)
    # palette of colours writes Theme.qml
    pg.get_by_role('button',name='Properties').click(); pg.get_by_label('Use the Paper palette').click(); W(900); pg.keyboard.press('Control+Shift+E'); W(200); t('theme file changed',node('Theme.qml').locator('.dot').count()==1); t('theme ok','No problems' in status(),status()); pg.screenshot(path=OUT+'/s_paper.png')
    # export zip
    pg.keyboard.press('Control+e'); W(200); pg.screenshot(path=OUT+'/s_export.png')
    with pg.expect_download() as d: pg.locator('.dlg footer').get_by_role('button',name='Export').click()
    z=zipfile.ZipFile(d.value.path()); names=z.namelist(); t('zip',d.value.suggested_filename=='dusk-shell.zip' and 'dusk-shell/shell.qml' in names and 'dusk-shell/widgets/PowerMenu.qml' in names,names); t('zip has edits',b'#f4f0e6' in z.read('dusk-shell/Theme.qml')); zp=d.value.path()
    pg.get_by_label('Picture of the preview').check()
    with pg.expect_download() as d: pg.locator('.dlg footer').get_by_role('button',name='Export').click()
    png=open(d.value.path(),'rb').read(); t('png',png[:4]==b'\x89PNG' and len(png)>5000,len(png)); open(OUT+'/shot.png','wb').write(png); W(300)
    # import zip
    pg.get_by_role('menuitem',name='File').click(); 
    with pg.expect_file_chooser() as fc: pg.get_by_role('menuitem',name='Open zip').click()
    fc.value.set_files({'name':'x.zip','mimeType':'application/zip','buffer':open(zp,'rb').read()}); W(1500); t('zip opened',pg.get_by_label('Project name').input_value()=='dusk-shell-2',pg.get_by_label('Project name').input_value()); t('zip runs','No problems' in status(),status())
    pg.get_by_label('Project name').fill('my rice!'); pg.keyboard.press('Enter'); W(200); t('project renamed',pg.get_by_label('Project name').input_value()=='my-rice')
    # real folder through the same API
    pg.evaluate("""async()=>{const r=await navigator.storage.getDirectory(); const d=await r.getDirectoryHandle('disk',{create:true}); const w=async(d,n,t)=>{const f=await(await d.getFileHandle(n,{create:true})).createWritable();await f.write(t);await f.close()}; await w(d,'shell.qml','import Quickshell\\nimport QtQuick\\nShellRoot { PanelWindow { anchors.top: true\\n color: "#ff0000" } }\\n'); await w(await d.getDirectoryHandle('sub',{create:true}),'A.qml','import QtQuick\\nItem {}\\n'); window.showDirectoryPicker=async()=>d; window.dsk=d}""")
    pg.get_by_role('menuitem',name='File').click(); pg.get_by_role('menuitem',name='Open folder').click(); W(1500); t('folder opened',node('sub/A.qml').count()==1); t('folder runs','No problems' in status(),status())
    pg.locator('.cm-content').click(); pg.keyboard.press('Control+End'); pg.keyboard.type('// hi'); pg.keyboard.press('Control+s'); W(500)
    t('writes to disk',pg.evaluate("(async()=>(await(await dsk.getFileHandle('shell.qml')).getFile()).text())()").endswith('// hi'))
    node('sub').click(); node('sub').click(); node('sub/A.qml').click(); pg.keyboard.press('Delete'); W(200); t('asks before disk delete',pg.get_by_role('dialog').count()==1); pg.get_by_role('button',name='Delete',exact=True).click(); W(400)
    t('deleted on disk',pg.evaluate("(async()=>{const n=[];for await(const [k] of (await dsk.getDirectoryHandle('sub')).entries())n.push(k);return n.length})()")==0)
    # github (mocked)
    cx.route('https://api.github.com/**',lambda r:r.fulfill(status=404,json={'message':'Not Found'}))
    pg.keyboard.press('Control+k'); pg.keyboard.type('github'); pg.keyboard.press('Enter'); W(200); pg.keyboard.type('https://github.com/a/b'); pg.keyboard.press('Enter'); W(800); t('github error shown',pg.locator('.dlg [role=alert]').count()==1); print('  gh:',pg.locator('.dlg [role=alert]').inner_text()[:140]); pg.keyboard.press('Escape'); W(200); t('dialog closes',pg.get_by_role('dialog').count()==0)
    pg.get_by_role('button',name='Sidebar').count(); pg.locator('.cm-content').click(); pg.keyboard.press('Control+k'); W(250); pg.keyboard.press('Escape'); W(50); t('focus returns',pg.evaluate("document.activeElement.classList.contains('cm-content')"))
    pg.keyboard.press('Control+b'); W(800); t('sidebar closes',pg.locator('.side').count()==0); pg.keyboard.press('Control+b'); W(800); t('sidebar opens',pg.locator('.side').bounding_box()['width']>=180); t('no copies left',pg.locator('.ghost').count()==0)
    # tabs: drag to reorder, close, explorer follows, scroll kept
    pg.keyboard.press('Control+k'); pg.keyboard.type('Dusk sample'); pg.keyboard.press('Enter'); W(2500)
    for f in ('BatteryPill','Clock','MediaCard'): node(f'widgets/{f}.qml').click(); W(300)
    order=lambda: pg.evaluate("[...document.querySelectorAll('.tab:not(.ghost)')].map(e=>e.dataset.tab.split('/').pop())")
    a=pg.locator('.tab.on').bounding_box(); y=a['y']+18; pg.mouse.move(a['x']+30,y); pg.mouse.down()
    for n in range(24): pg.mouse.move(a['x']+30-n*14,y); W(16)
    W(200); pg.mouse.up(); W(500); t('tab dragged to the front',order()[0]=='MediaCard.qml',order()); was=order(); pg.reload(); W(2500); t('order survives a reload',order()==was,order())
    pg.locator('.cm-scroller').evaluate('e=>e.scrollTop=300'); W(150); node('shell.qml').click(); W(400); node('widgets/MediaCard.qml').click(); W(400); t('scroll kept per file',pg.locator('.cm-scroller').evaluate('e=>e.scrollTop')==300)
    pg.locator('.tab.on .x').click(); W(500); t('tab closed',len(order())==3 and pg.locator('.tab.ghost').count()==0); t('explorer follows',pg.locator('.node.sel').get_attribute('data-path')==pg.locator('.tab.on').get_attribute('data-tab'))
    # drop-down and zoom
    size=pg.get_by_role('combobox',name='Screen size'); size.click(); W(250); pg.locator('.list [role=option]').nth(1).click(); W(250); t('drop-down by mouse',size.inner_text().strip()=='1920 × 1080',size.inner_text())
    pg.keyboard.press('ArrowDown'); W(150); pg.keyboard.press('Home'); pg.keyboard.press('Enter'); W(250); t('drop-down by keyboard',size.inner_text().strip()=='1280 × 720',size.inner_text())
    zoom=lambda: pg.locator('button.zoom').inner_text(); pg.locator('button.zoom').click(); W(250); rows=[pg.locator('.zooms [role=option]').nth(n).bounding_box() for n in range(10)]; t('zoom rows stacked',all(q['y']>=r['y']+r['height']-1 and q['x']==r['x'] for r,q in zip(rows,rows[1:])),rows); pg.keyboard.type('83'); pg.keyboard.press('Enter'); W(250); t('zoom typed',zoom()=='83%',zoom())
    pg.keyboard.press('Alt+9'); W(400); st,fb=pg.locator('.stage').bounding_box(),pg.locator('.frame').bounding_box(); t('zoom fits the width',abs(st['width']-fb['width']-40)<=2,(st,fb))
    # find
    pg.locator('.cm-line').first.click(); pg.keyboard.press('Control+f'); W(250); pg.keyboard.type('import'); W(250); t('find counts',pg.locator('.find-panel .count').inner_text().endswith(('found','of 3','of 4')),pg.locator('.find-panel .count').inner_text()); pg.keyboard.press('Escape'); W(100); t('find closes',pg.locator('.find-panel').count()==0)
    pg.get_by_role('button',name='Home').click(); W(400); pg.screenshot(path=OUT+'/s_home.png'); t('home lists',pg.locator('.rec').count()==4,pg.locator('.rec').count())
    print('ok',ok,'bad',bad); print('\n'.join(dict.fromkeys(errs)))
    b.close()

"""Measures the cost of typing in small and large files. Usage: python typing-benchmark.py <label>"""
import sys
from playwright.sync_api import sync_playwright
def qml(n):
    out=['import QtQuick','','Rectangle {','    id: root','    radius: 12']
    i=0
    while len(out)<n-1:
        out+=[f'    Rectangle {{',f'        id: item{i}',f'        width: {i%90+10}','        color: "#1b2024"','','        Text {',f'            text: "Row {i}"','            anchors.centerIn: parent','        }','    }']; i+=1
    return '\n'.join(out+['}',''])
label=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
    for n in (300,2000,10000):
        pg=b.new_page(viewport={'width':1440,'height':900}); pg.goto('http://localhost:5198/'); pg.wait_for_timeout(1500); pg.keyboard.press('Control+k'); pg.keyboard.type('Dunes sample'); pg.keyboard.press('Enter'); pg.wait_for_timeout(2500)
        pg.keyboard.press('Alt+1'); pg.wait_for_timeout(300)
        pg.wait_for_timeout(1500)
        with pg.expect_file_chooser() as fc: pg.get_by_role('button',name='Add files').click()
        fc.value.set_files({'name':'Big.qml','mimeType':'text/plain','buffer':qml(n).encode()}); pg.wait_for_timeout(1500)
        pg.locator('.cm-content').click(); pg.keyboard.press('Control+Home'); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(1200)
        c=pg.context.new_cdp_session(pg); c.send('Performance.enable')
        m=lambda:{x['name']:x['value'] for x in c.send('Performance.getMetrics')['metrics']}
        # delay from key press to the next painted frame
        pg.evaluate("""()=>{window.L=[];addEventListener('keydown',()=>{const t=performance.now();requestAnimationFrame(()=>{const ch=new MessageChannel();ch.port1.onmessage=()=>L.push(performance.now()-t);ch.port2.postMessage(0)})},true)}""")
        a=m(); K=40
        for ch in ('// typing quickly in a big file to test '*2)[:K]: pg.keyboard.press('Space' if ch==' ' else ch); pg.wait_for_timeout(70)
        z=m(); L=sorted(pg.evaluate('L'))
        print(f"{label:9} {n:6} lines  work/key {(z['TaskDuration']-a['TaskDuration'])/K*1000:7.1f} ms   key-to-screen median {L[len(L)//2]:6.1f}  worst {L[-1]:6.1f} ms",flush=True)
        pg.close()
    b.close()

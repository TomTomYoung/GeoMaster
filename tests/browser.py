"""Run with Playwright, Chromium and Python 3."""
import json
import os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
from xml.etree import ElementTree
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

http = ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=str(root)))
Thread(target=http.serve_forever,daemon=True).start()
url = 'http://127.0.0.1:'+str(http.server_port)+'/'
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for width in [320,375,820,1280]:
        page=b.new_page(viewport={'width':width,'height':780},has_touch=True,device_scale_factor=2)
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.set_default_timeout(3500)
        page.goto(url)
        page.wait_for_selector('#tools [aria-pressed=true]')
        canvas=page.locator('#geometry-canvas')
        box=canvas.bounding_box()
        def tap(x,y):
            canvas.tap(position={'x':box['width']/2+x,'y':box['height']/2-y})
        def count(n):
            assert page.inner_text('#object-count')==str(n)+'個',page.inner_text('#object-count')
        tap(0,50)
        page.click('[data-tool=segment]')
        tap(-50,0)
        page.click('#undo')
        count(1)
        tap(-50,0)
        tap(50,0)
        count(2)
        assert '長さ 100' in page.inner_text('#info')
        page.click('#perpendicular')
        count(3)
        page.select_option('#other','1')
        page.click('#cross')
        count(4)
        assert '(0, 0)' in page.inner_text('#info')
        page.click('#clear')
        count(0)
        page.click('#undo')
        count(4)
        page.click('#redo')
        count(0)
        page.click('#undo')
        page.click('#file')
        with page.expect_download() as result:
            page.click('#save')
        original=result.value.path().read_bytes()
        assert len(json.loads(original))==4
        with page.expect_download() as svg:
            page.click('#svg')
        tree=ElementTree.fromstring(svg.value.path().read_bytes())
        assert len(tree.findall('{*}line'))==2
        page.fill('#json-output','[{"type":"circle","radius":-2}]')
        page.click('#apply')
        assert page.inner_text('#feedback')
        count(4)
        page.click('#close')
        page.click('#sample')
        count(8)
        page.click('#file')
        page.set_input_files('#upload',{'name':'saved.json','mimeType':'application/json','buffer':original})
        page.wait_for_selector('dialog',state='hidden')
        count(4)
        page.select_option('#objects','0')
        page.fill('[name="p.x"]','25')
        page.click('#edit button.primary')
        assert '(25, 50)' in page.inner_text('#info')
        page.click('#undo')
        assert '(0, 50)' in page.inner_text('#info')
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box()
        page.click('#reset-view')
        box=canvas.bounding_box()
        x,y=box['x']+box['width']/2,box['y']+box['height']/2
        page.mouse.move(x,y-50)
        page.mouse.down()
        page.mouse.move(x+50,y-50,steps=4)
        page.mouse.up()
        assert '(50, 50)' in page.inner_text('#info')
        page.keyboard.press('Control+z')
        assert '(0, 50)' in page.inner_text('#info')
        page.click('[data-tool=point]')
        canvas.scroll_into_view_if_needed()
        box=canvas.bounding_box()
        cdp=page.context.new_cdp_session(page)
        def pinch(event,r):
            fingers=[{'id':i,'x':box['x']+box['width']/2+dx,'y':box['y']+box['height']/2} for i,dx in enumerate([-r,r])]
            cdp.send('Input.dispatchTouchEvent',{'type':event,'touchPoints':fingers if r else []})
        zoom=page.inner_text('#zoomText')
        pinch('touchStart',30)
        pinch('touchMove',65)
        pinch('touchEnd',0)
        count(4)
        assert page.inner_text('#zoomText')!=zoom
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.close()
        print('OK',width,flush=True)
    b.close()
http.shutdown()
assert not errors,errors

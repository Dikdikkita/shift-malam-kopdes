"""Uji end-to-end di browser: python3 tests/e2e.py  (butuh Playwright + Chromium)."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = (Path(__file__).resolve().parent.parent / 'index.html').as_uri()
results, errors = [], []

def check(name, cond, extra=''):
    results.append(bool(cond))
    print(('LULUS ' if cond else 'GAGAL ') + name + (f'  [{extra}]' if extra and not cond else ''))

# Bot pemain: hanya memakai input (WASD, arah pandang, tombol), tanpa teleport.
BOT = r'''
window.T = {
  g: () => KD.game,
  step(sec){ for(let t=0;t<sec;t+=1/60) KD.game.update(1/60); KD.game.render(); },
  press(code){ KD.game.input.pressedKeys[code]=true; KD.game.update(1/60); },
  nav: null,
  walkTo(tx, ty, reach){
    const g=KD.game, p=g.player;
    if(!T.nav) T.nav = new KD.Navigation(g.map, g.map.data.playerStart, KD.CONFIG.PLAYER.radius+0.03);
    let path = T.nav.findPath(p.x,p.y,tx,ty);
    for(let i=0;i<60*90;i++){
      if(!g.state.isGameplay()) return false;
      if(Math.hypot(tx-p.x,ty-p.y) <= reach){ g.input.down={}; return true; }
      while(path.length && Math.hypot(path[0].x-p.x,path[0].y-p.y)<0.1) path.shift();
      const n = path[0] || {x:tx,y:ty};
      p.yaw = Math.atan2(n.y-p.y, n.x-p.x);
      // buka pintu geser yang menghalangi dengan tombol E
      for(const d of Object.values(g.map.doors)){
        if(d.target===0 && Math.hypot(d.x+0.5-p.x,d.y+0.5-p.y)<1.2 &&
           Math.abs(KD.U.angleDiff(p.yaw,Math.atan2(d.y+0.5-p.y,d.x+0.5-p.x)))<0.7){
          const it=g.findInteraction(); if(it && it.type==='door') T.press('KeyE');
        }
      }
      g.input.down={KeyW:true};
      g.update(1/60);
      if(i%90===89) path = T.nav.findPath(p.x,p.y,tx,ty);
    }
    g.input.down={};
    return false;
  },
  face(x,y){ const p=KD.game.player; p.yaw=Math.atan2(y-p.y,x-p.x); }
};
'''

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    page.set_default_timeout(90000)
    page.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_function('window.KD && KD.game', timeout=30000)
    page.evaluate(BOT)
    ev = page.evaluate
    state = lambda: ev('KD.game.state.current')
    wait_state = lambda s, t=60000: page.wait_for_function(f'KD.game.state.current === "{s}"', timeout=t)
    wait = page.wait_for_timeout

    print('--- Menu, settings, credits (klik sungguhan) ---')
    check('mulai di MAIN_MENU', state() == 'MAIN_MENU')
    page.click('#menu [data-action=settings]')
    check('SETTINGS terbuka', page.is_visible('#panel-settings'))
    for sid, val in (('set-master', 40), ('set-ambient', 30), ('set-sensitivity', 150)):
        ev(f'(()=>{{const e=document.getElementById("{sid}"); e.value={val}; e.dispatchEvent(new Event("input"));}})()')
    s = ev('KD.game.settings')
    check('slider tersimpan', s['master'] == 40 and s['ambient'] == 30 and s['sensitivity'] == 150, s)
    wait(300)
    check('volume audio diterapkan', ev('Math.abs(KD.game.audio.master.gain.value-0.4)<0.01 && Math.abs(KD.game.audio.ambient.gain.value-0.3)<0.01'))
    for q, w in (('low', 384), ('high', 720), ('medium', 512)):
        page.select_option('#set-quality', q)
        check(f'kualitas {q}', ev('KD.game.renderer.w') == w)
    page.click('#set-fullscreen'); wait(600)
    check('fullscreen aktif', ev('!!document.fullscreenElement'))
    page.click('#set-fullscreen'); wait(600)
    check('fullscreen nonaktif', ev('!document.fullscreenElement'))
    page.click('#panel-settings [data-action=close-panel]')
    page.click('#menu [data-action=credits]')
    check('CREDITS terbuka', page.is_visible('#panel-credits'))
    page.keyboard.press('Escape'); wait(300)
    check('Esc menutup panel', not page.is_visible('#panel-credits'))
    page.reload(); page.wait_for_function('window.KD && KD.game'); ev(BOT)
    check('settings bertahan setelah reload', ev('KD.game.settings.sensitivity') == 150)

    print('--- Intro, kontrol, jeda ---')
    page.click('#menu [data-action=new-game]'); wait(300)
    check('NEW GAME -> INTRO', state() == 'INTRO')
    x0 = ev('KD.game.player.x')
    page.keyboard.down('w'); wait(500); page.keyboard.up('w')
    check('tidak bisa bergerak saat intro', ev('KD.game.player.x') == x0)
    wait(600); page.keyboard.press('Space'); wait_state('PLAYING')
    check('intro bisa dilewati', True)
    # Catatan: pointer lock di Chromium headless sangat memperlambat frame (juga pada halaman kosong),
    # jadi pemeriksaan di sini menunggu hasil, bukan menunggu durasi tertentu.
    def until(js):
        try:
            page.wait_for_function(js, timeout=60000); return True
        except Exception:
            return False
    page.keyboard.down('w')
    check('W menggerakkan pemain', until(f'KD.game.player.x < {x0 - 0.5}'))
    page.keyboard.up('w')
    page.keyboard.down('Shift'); page.keyboard.down('s')
    check('Shift sprint menguras stamina', until('KD.game.player.stamina < 99'))
    page.keyboard.up('s'); page.keyboard.up('Shift')
    check('HUD tampil', page.is_visible('#hud') and page.inner_text('#key-count') == '0/5')
    locked = ev('KD.game.input.locked()')
    print('      pointer lock di headless:', locked)
    if locked:
        # gerak mouse headless saling meniadakan saat terkunci, jadi kirim event dengan movementX
        yaw = ev('KD.game.player.yaw')
        ev('document.dispatchEvent(new MouseEvent("mousemove", {movementX: 150}))')
        check('mouse memutar pandangan', until(f'Math.abs(KD.game.player.yaw - {yaw}) > 0.3'))
        ev('document.exitPointerLock()')   # sama seperti browser saat Esc ditekan
        wait_state('PAUSED', 60000)
        check('lepas pointer lock (Esc) -> PAUSED', True)
    else:
        page.keyboard.press('Escape'); wait_state('PAUSED', 60000)
        check('Esc -> PAUSED', True)
    snap = '[KD.game.ghost.x, KD.game.ghost.y, KD.game.ghost.idle, KD.game.player.x, KD.game.time]'
    before = ev(snap); page.keyboard.down('w'); wait(900); page.keyboard.up('w')
    check('Ghost, pemain, dan waktu diam saat jeda', ev(snap) == before)
    page.click('#pause [data-action=controls]')
    check('panel kontrol di menu jeda', page.is_visible('#panel-controls'))
    page.click('#panel-controls [data-action=close-panel]')
    page.click('#pause [data-action=resume]'); wait(300)
    check('LANJUTKAN -> PLAYING', state() == 'PLAYING')
    wait(1200); page.keyboard.press('p'); wait(500)
    check('P menjeda', state() == 'PAUSED')
    page.keyboard.press('p'); wait(300)
    check('P melanjutkan', state() == 'PLAYING')
    page.keyboard.press('p'); wait(300)
    page.click('#pause [data-action=main-menu]'); wait(300)
    check('jeda -> MAIN MENU', state() == 'MAIN_MENU')

    print('--- Tamat penuh: 5 kunci hanya dengan input ---')
    ev('KD.engine.stop(); KD.game.action("new-game"); T.step(0.8); T.press("Space")')
    ev('(()=>{const g=KD.game; g.ghost.reset({x:2,y:2,yaw:0}); g.ghost.update=()=>false;})()')  # Ghost dimatikan untuk uji objektif
    ev('T.walkTo(5.0,22.3,0.25); T.face(5.0,23.4); T.press("KeyE")')
    check('pintu terkunci menampilkan pesan', 'belum ditemukan' in page.inner_text('#message'), page.inner_text('#message'))
    check('pintu tidak terbuka tanpa kunci', ev('!KD.game.map.exitOpen && KD.game.state.current==="PLAYING"'))
    for n in range(5):
        r = ev('''(()=>{const g=KD.game, p=g.player;
          const k=g.items.keys().filter(k=>k.state==='world').sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
          const near=T.walkTo(k.x,k.y,0.95); T.face(k.x,k.y); g.update(1/60); T.press('KeyF');
          const got=g.inventory.held===k;
          const other=g.items.items.find(i=>i.state==='world'); const second=g.inventory.take(other);
          const back=T.walkTo(5.0,22.3,0.25); T.face(5.0,23.4); T.press('KeyE');
          return {near,got,second,back,locks:g.map.exitLocks,at:[k.x,k.y]};})()''')
        check(f'kunci {n+1}: ditemukan, diambil, dipasang', r['got'] and not r['second'] and r['locks'] == n + 1, r)
        ev('T.step(0.05)')
        check(f'HUD {n+1}/5', page.inner_text('#key-count') == f'{n+1}/5')
        if n == 3:
            ev('T.press("KeyE")')
            check('4 kunci: pintu tetap terkunci', ev('!KD.game.map.exitOpen'))
    ev('T.press("KeyE")')
    check('5 kunci: pintu terbuka', ev('KD.game.map.exitOpen'))
    ev('T.press("KeyE")')
    check('keluar -> ESCAPE_CUTSCENE', state() == 'ESCAPE_CUTSCENE')
    pos = ev('[KD.game.player.x, KD.game.player.y]')
    ev('KD.game.input.down={KeyS:true}; T.step(2); KD.game.input.down={}')
    check('input diabaikan saat cutscene', ev('[KD.game.player.x, KD.game.player.y]') == pos)
    ev('T.step(11)')
    check('cutscene selesai -> VICTORY', state() == 'VICTORY')
    check('teks YOU ESCAPED', page.is_visible('#victory') and 'YOU ESCAPED' in page.inner_text('#victory'))
    ev('T.step(6)')
    check('otomatis kembali ke MAIN_MENU', state() == 'MAIN_MENU')
    ev('delete KD.game.ghost.update')

    print('--- Tertangkap, Game Over, Retry ---')
    start = 'KD.game.action("new-game"); T.step(0.8); T.press("Space");'
    ev(start)
    keys1 = ev('KD.game.items.keys().map(k=>k.x+","+k.y).join("|")')
    ev('(()=>{const g=KD.game,p=g.player; g.inventory.take(g.items.keys()[0]); g.ghost.reset({x:p.x-1.8,y:p.y,yaw:0}); g.ghost.idle=0; T.step(0.5);})()')
    check('Ghost melihat -> CHASE', state() == 'CHASE', state())
    ev('T.step(1)')
    check('tertangkap -> CAUGHT', state() == 'CAUGHT', state())
    reds = []
    for _ in range(8):
        ev('T.step(0.4)'); reds.append(float(ev('document.getElementById("red").style.opacity')))
    check('overlay merah naik bertahap sampai 0.9', reds == sorted(reds) and abs(reds[-1] - 0.9) < 0.01 and 0 < reds[2] < 0.9, reds)
    ev('T.step(2)')
    check('GAME_OVER', state() == 'GAME_OVER' and page.is_visible('#gameover'))
    held = ev('KD.game.inventory.held && KD.game.inventory.held.id')
    ev('T.press("KeyG"); T.press("KeyQ")')
    check('inventory tidak aktif saat game over', ev('KD.game.inventory.held && KD.game.inventory.held.id') == held)
    page.click('#gameover [data-action=retry]')
    check('RETRY -> PLAYING bersih', ev('KD.game.state.current==="PLAYING" && !KD.game.inventory.held && KD.game.map.exitLocks===0 && KD.game.ghost.mode==="PATROL"'))
    check('kunci diacak ulang', ev('KD.game.items.keys().map(k=>k.x+","+k.y).join("|")') != keys1)

    print('--- Bersembunyi ---')
    enter = '''(()=>{const g=KD.game, s=g.map.hideSpots.find(s=>s.id==="%s"), p=g.player;
      p.x=s.entry.x; p.y=s.entry.y; T.face((s.x0+s.x1)/2,(s.y0+s.y1)/2); g.update(1/60); T.press("KeyE"); })()'''
    for sid in ('L-istirahat', 'K-istirahat1'):
        ev('(()=>{const g=KD.game; g.ghost.reset({x:2,y:2,yaw:0}); g.ghost.idle=1e9;})()')
        ev(enter % sid)
        check(f'{sid}: HIDING', state() == 'HIDING')
        at = ev('[KD.game.player.x, KD.game.player.y]')
        ev('KD.game.input.down={KeyW:true,KeyD:true}; T.step(0.6); KD.game.input.down={}; T.press("KeyF")')
        check(f'{sid}: tidak bisa bergerak', ev('[KD.game.player.x, KD.game.player.y]') == at)
        ev('T.press("KeyE")')
        check(f'{sid}: keluar dengan E', state() == 'PLAYING')
    ev(enter % 'L-istirahat')
    ev('(()=>{const g=KD.game,p=g.player; g.ghost.reset({x:p.hidden?g.hiding.saved.x:p.x,y:g.hiding.saved.y,yaw:0}); g.ghost.idle=1e9; T.step(1);})()')
    check('Ghost di depan lemari tidak menangkap yang sembunyi', state() == 'HIDING')
    ev('T.press("KeyE")')
    check('keluar tepat di depan Ghost -> CAUGHT (tidak membeku)', state() == 'CAUGHT', state())
    ev('T.step(6)')
    check('lalu GAME_OVER', state() == 'GAME_OVER')
    page.click('#gameover [data-action=main-menu]')
    check('Game Over -> MAIN MENU', state() == 'MAIN_MENU')

    print('--- Lempar / jatuhkan lewat tombol ---')
    ev(start)
    r = ev('''(()=>{const g=KD.game,p=g.player; g.ghost.reset({x:2,y:2,yaw:0}); g.ghost.idle=1e9;
      const k=g.items.keys()[0]; g.inventory.take(k); p.x=28; p.y=9.8; p.yaw=Math.PI;
      T.press('KeyQ'); T.step(2); const d=Math.hypot(k.x-p.x,k.y-p.y), free=!g.inventory.held && k.state==='world';
      T.walkTo(k.x,k.y,0.8); T.face(k.x,k.y); g.update(1/60); T.press('KeyF'); const again=g.inventory.held===k;
      T.press('KeyG'); T.step(1); const d2=Math.hypot(k.x-p.x,k.y-p.y);
      return {d,free,again,d2};})()''')
    check('Q melempar ke depan', r['free'] and r['d'] > 1, r)
    check('item lemparan bisa diambil lagi (F)', r['again'], r)
    check('G menjatuhkan di posisi pemain', r['d2'] < 0.6, r)

    print('--- Soak: 10 menit bermain acak dengan Ghost aktif ---')
    r = ev('''(()=>{const g=KD.game, rnd=KD.U.rng(3), codes=['KeyE','KeyF','KeyG','KeyQ']; let caught=0, seen=new Set();
      for(let i=0;i<36000;i++){
        const s=g.state.current; seen.add(s);
        if(s==='GAME_OVER'){caught++; g.action('retry');}
        // berkala pindahkan pemain ke dekat Ghost agar siklus kejar/tertangkap teruji
        if(i%1500===700 && g.state.is('PLAYING')){
          const n=g.nav.point(g.nav.nearestNode(g.ghost.x+Math.cos(g.ghost.facing)*2, g.ghost.y+Math.sin(g.ghost.facing)*2));
          g.player.x=n.x; g.player.y=n.y;
        }
        if(i%45===0){ g.input.down={KeyW:rnd()<0.8, ShiftLeft:rnd()<0.3, KeyA:rnd()<0.15}; g.player.yaw+=rnd()*3-1.5; }
        if(rnd()<0.02) g.input.pressedKeys[codes[Math.floor(rnd()*4)]]=true;
        g.update(1/60); if(i%600===0) g.render();
        if(g.state.isGameplay() && !g.player.hidden && g.map.isBlocked(g.player.x,g.player.y,0.199)) return {stuck:[g.player.x,g.player.y]};
      }
      g.input.down={}; return {caught, seen:[...seen]};})()''')
    check('tidak menembus atau membeku', 'stuck' not in r, r)
    print('      state yang terlewati:', r.get('seen'), '· tertangkap', r.get('caught'), 'kali')
    seen = set(r.get('seen') or [])
    check('soak melewati CHASE, CAUGHT, GAME_OVER', {'CHASE', 'CAUGHT', 'GAME_OVER'} <= seen, seen)

    print('--- Performa (engine berjalan, rAF) ---')
    page.close()
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    page.set_default_timeout(90000)
    page.on('console', lambda m: errors.append(m.text) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL); page.wait_for_function('window.KD && KD.game')
    ev, wait = page.evaluate, page.wait_for_timeout
    ev('KD.game.input.lock = () => {}')   # tanpa pointer lock, lihat catatan di atas
    for q in ('low', 'medium', 'high'):
        ev(f'KD.game.settings.quality="{q}"; KD.game.applySettings()')
        page.click('#menu [data-action=new-game]'); wait(900); page.keyboard.press('Space'); wait(4000)
        print(f'      {q:6s}: {ev("KD.engine.fps"):5.1f} fps, render {ev("KD.game.renderer.stats.ms"):.1f} ms')
        page.keyboard.press('p'); wait(400); page.click('#pause [data-action=main-menu]'); wait(400)
    ev('KD.game.settings.quality="medium"; KD.game.applySettings()')

    print('--- EXIT ---')
    page.click('#menu [data-action=exit]'); wait(700)
    check('EXIT menutup tab atau memberi tahu', page.is_closed() or 'Tutup tab' in page.inner_text('#menu-notice'))
    browser.close()

check('tidak ada error/warning console', not errors, errors[:5])
print(f'\n{sum(results)}/{len(results)} pemeriksaan lulus')
sys.exit(0 if all(results) else 1)

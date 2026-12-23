/* ============================================================================
 * home.js — GENERATED from canonical landing.html (inline <script>, lines 763-968)
 * Byte-exact. Loaded LAST by home-loader.js, after the template is injected.
 * Do not hand-edit; regenerate from landing.html.
 * ============================================================================ */
  // Pricing and the legal texts are Webflow pages; the earlier ?page= addresses forward to them.
  (function(){
    var m = /[?&]page=([a-z]+)/.exec(location.search);
    var moved = { pricing:'/pricing', terms:'/terms-of-use', privacy:'/privacy-policy', refunds:'/refund-policy' };
    if (m && moved.hasOwnProperty(m[1])) location.replace(moved[m[1]]);
  })();

  document.getElementById('yr').textContent = new Date().getFullYear();

  var nav = document.getElementById('nav');
  var onScroll = function(){ nav.classList.toggle('scrolled', window.scrollY > 24); };
  onScroll(); window.addEventListener('scroll', onScroll, { passive:true });

  var rs = document.querySelectorAll('.r');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold:.14, rootMargin:'0px 0px -10% 0px' });
    rs.forEach(function(el){ io.observe(el); });
  } else { rs.forEach(function(el){ el.classList.add('in'); }); }

  // Background clips. Two faststart encodes of the same clip: a light 720p one (0.9 MB)
  // for phones / data-saver — the HTML ships this one — and a 1080p one (2.8 MB) that
  // large screens switch to.
  //
  // Autoplay of a <video> is decided by the OS, not by the page: iOS in Low Power Mode refuses
  // it (play() rejects with NotAllowedError) until the visitor taps. To make motion appear with
  // NO tap in every case, a refusal is answered by an animated WebP of the same footage (images
  // animate without any permission). It is fetched ONLY after a real refusal, so normal visits
  // pay nothing. A later tap that lets the video play swaps the video back in.
  var HERO_DESKTOP_SRC = 'https://skymotion-cdn.b-cdn.net/home/hero-d.mp4';
  var HERO_FALLBACK_SRC = 'https://skymotion-cdn.b-cdn.net/home/hero-fallback.webp';
  function wantsLightClip(){
    var c = navigator.connection;
    return window.matchMedia('(max-width:900px)').matches || !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')));
  }
  function showMotionFallback(v){
    if(v.__smFb || !v.parentNode || !window.matchMedia('(max-width:900px)').matches) return;   // phones only
    var img = new Image();
    img.className = 'sm-vidfb'; img.alt = ''; img.decoding = 'async'; img.setAttribute('aria-hidden', 'true');
    img.src = HERO_FALLBACK_SRC;
    v.parentNode.insertBefore(img, v.nextSibling);
    v.style.visibility = 'hidden';
    v.__smFb = img;
  }
  function hideMotionFallback(v){
    if(!v.__smFb) return;
    v.__smFb.parentNode && v.__smFb.parentNode.removeChild(v.__smFb);
    v.__smFb = null; v.style.visibility = '';
  }
  function startVideo(v){ if(!v) return;
    if(!wantsLightClip() && !v.getAttribute('src')){ v.src = HERO_DESKTOP_SRC + (v.classList.contains('pro__vid') ? '?pro' : ''); v.load(); }
    var refused = 0;
    var forceBlocked = /[?&]smforce=blocked/.test(location.search);   // preview/test: behave as if autoplay were refused
    function refuse(){
      v.__smPlay = 'NotAllowedError';
      refused++;
      if(refused < 3){ setTimeout(attempt, 500 * refused); }   // a couple of quick retries (cheap) ...
      else { showMotionFallback(v); }                          // ... then motion without the video
    }
    function attempt(){
      if(!v.paused && v.__smPlay === 'ok') return;
      if(forceBlocked){ refuse(); return; }
      var p = v.play();
      if(p && p.then){
        p.then(function(){ v.__smPlay = 'ok'; hideMotionFallback(v); }, function(err){
          if(err && err.name === 'NotAllowedError'){ refuse(); }
          else { v.__smPlay = (err && err.name) || 'error'; }
        });
      }
    }
    attempt();
    v.addEventListener('canplay', function(){ if(v.paused && !v.__smFb) attempt(); }, { once:true });
    document.addEventListener('visibilitychange', function(){ if(!document.hidden && v.paused && !v.__smFb) attempt(); });
    // A real tap always counts as a gesture (touchend/pointerup/click; scroll and touchstart do not on iOS).
    ['touchend','pointerup','click'].forEach(function(ev){
      window.addEventListener(ev, function(e){
        if(!e.isTrusted || !v.paused) return;   // only a real gesture can unlock playback
        forceBlocked = false;
        var q = v.play();
        if(q && q.then){ q.then(function(){ v.__smPlay = 'ok'; hideMotionFallback(v); }, function(){}); }
      }, { passive:true });
    });
  }
  startVideo(document.querySelector('.hero__video'));

  // The Pro reel starts together with the page, exactly like the hero (no scroll-triggered
  // start): the clips are now light (0.9 MB on phones), so there is nothing to wait for.
  startVideo(document.querySelector('.pro__vid'));

  // SCHEME route: draw while the section is in view, reset when it leaves (no loop)
  (function(){
    var sc = document.querySelector('.scheme');
    if(!sc) return;
    if(!('IntersectionObserver' in window)){ sc.classList.add('drawing'); return; }
    var so = new IntersectionObserver(function(es){
      es.forEach(function(e){ sc.classList.toggle('drawing', e.isIntersecting); });
    }, { threshold:0.3 });
    so.observe(sc);
  })();

  // re-play the steps route draw every time the section enters view
  (function(){
    var sc = document.querySelector('.scheme');
    if(!sc) return;
    if(!('IntersectionObserver' in window)){ sc.classList.add('drawing'); return; }
    var io2 = new IntersectionObserver(function(es){
      es.forEach(function(e){ sc.classList.toggle('drawing', e.isIntersecting); });
    }, { threshold:0.2 });
    io2.observe(sc);
  })();

  // How-to-use: the dashed route draws in sync with scroll
  (function(){
    var viz = document.querySelector('.viz');
    var scheme = document.querySelector('.scheme');
    if(!viz || !scheme) return;
    if(window.matchMedia('(prefers-reduced-motion:reduce)').matches){ viz.style.clipPath='none'; viz.style.opacity='1'; return; }
    var ticking = false;
    function update(){
      ticking = false;
      var r = scheme.getBoundingClientRect();
      var vh = window.innerHeight;
      var p = (vh * 0.85 - r.top) / (vh * 0.55);   // 0 entering → 1 fully drawn
      p = Math.min(Math.max(p, 0), 1);
      viz.style.clipPath = 'inset(0 ' + ((1 - p) * 100).toFixed(2) + '% 0 0)';
      viz.style.opacity = p > 0 ? '1' : '0';
    }
    function onScroll(){ if(!ticking){ ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive:true });
    window.addEventListener('resize', onScroll);
    update();
  })();

  // Pro: pitch parallax (own section, stays) + separate word-by-word slogan
  (function(){
    var pro = document.getElementById('pro');
    if(!pro) return;
    var pitchSec = pro.querySelector('.pro__pitchSec');
    var video = pro.querySelector('.pro__video');
    var sloganSec = pro.querySelector('.pro__sloganSec');
    var words = pro.querySelectorAll('.pro__slogan .w');
    if(window.matchMedia('(prefers-reduced-motion:reduce)').matches){
      words.forEach(function(w){ w.classList.add('on'); });
      return;
    }
    var ticking = false;
    function set(el, on){ if(el) el.classList.toggle('on', on); }
    function update(){
      ticking = false;
      var vh = window.innerHeight;
      // PITCH: start the moment the video enters from the bottom (top = vh) → sharp as it rises in
      if(video && pitchSec){
        var rawp = (vh - pitchSec.getBoundingClientRect().top) / vh;   // 0 entering, 1 pinned
        var vp = Math.min(Math.max(rawp / 0.65, 0), 1);
        video.style.transform = 'scale(' + (1.06 - 0.06 * vp).toFixed(3) + ')';
        video.style.filter = 'blur(' + (6 * (1 - vp)).toFixed(2) + 'px)';
      }
      // SLOGAN: words appear as its section enters — no dead scroll
      if(sloganSec){
        var sp = Math.min(Math.max((vh - sloganSec.getBoundingClientRect().top) / sloganSec.offsetHeight, 0), 1);
        set(words[0], sp > 0.40);
        set(words[1], sp > 0.56);
        set(words[2], sp > 0.72);
      }
    }
    function onScroll(){ if(!ticking){ ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive:true });
    window.addEventListener('resize', onScroll);
    update();
  })();

  // LIBRARY guided tour — auto-advancing spotlight on the mockup
  (function(){
    var lib = document.querySelector('.lib');
    if(!lib) return;
    var spot = lib.querySelector('.tour__spot');
    var tip = lib.querySelector('.tour__tip');
    if(!spot || !tip) return;
    var tipTitle = tip.querySelector('.tour__title');
    var tipText = tip.querySelector('.tour__text');
    var dots = tip.querySelectorAll('.tour__dots i');
    var steps = [
      { sel:'.fchips', selM:'.fchips', title:"Set your conditions", text:"Tell SkyMotion where you're flying, what surrounds you, and how comfortable you feel in the air." },
      { sel:'.asst__h span', selM:'.lib__mfilters', title:"See what fits", text:"SkyMotion brings forward moves and plans matched to your location and conditions." },
      { sel:'.mtile:not(.mtile--plan)', selM:'.mtile:not(.mtile--plan)', title:"Preview the move", text:"See the shot, difficulty level, and estimated flight time before you decide to fly it." },
      { sel:'.mtile--plan', selM:'.mtile--plan', title:"Explore complete plans", text:"Plans combine several moves into a shooting sequence you can follow, adapt, and make your own." },
      { sel:'.mgrid', selM:'.mgrid', title:"Move or Plan?", text:"Choose a Move when one shot sparks an idea. Choose a Plan when you want a complete sequence." }
    ];
    var isM = function(){ return window.matchMedia('(max-width:760px)').matches; };
    var i = 0, timer = null, running = false;
    function place(){
      var mobile = isM();
      // on mobile, the conditions step opens the filter drawer (like the real app); other steps close it
      lib.classList.toggle('drawer-open', mobile && i===0);
      var sel = (mobile && steps[i].selM) ? steps[i].selM : steps[i].sel;
      var t = lib.querySelector(sel);
      if(!t) return;
      // set text first so the tip's real height is known before positioning
      tipTitle.textContent = steps[i].title;
      tipText.textContent = steps[i].text;
      dots.forEach(function(d,di){ d.classList.toggle('on', di===i); });
      var lr = lib.getBoundingClientRect(), tr = t.getBoundingClientRect(), pad = 8;
      var x = tr.left - lr.left - pad, y = tr.top - lr.top - pad, w = tr.width + pad*2, h = tr.height + pad*2;
      spot.style.left = x+'px'; spot.style.top = y+'px'; spot.style.width = w+'px'; spot.style.height = h+'px';
      var tw = Math.min(250, lr.width - 20);
      tip.style.width = tw+'px';
      var tx = Math.min(Math.max(x, 10), lr.width - tw - 10);
      var th = tip.offsetHeight || 120;
      var below = y + h + 12, above = y - th - 12, ty;
      if(below + th + 10 <= lr.height) ty = below;          // fits under the highlight
      else if(above >= 10) ty = above;                      // else flip above it
      else ty = Math.max(10, lr.height - th - 10);          // else clamp inside the frame
      tip.style.left = tx+'px'; tip.style.top = ty+'px';
    }
    function next(){ i = (i+1) % steps.length; place(); }
    function reset(){ if(timer) clearInterval(timer); timer = setInterval(next, 4800); }
    function start(){ if(running) return; running = true; lib.classList.add('tour-on'); place(); reset(); }
    function stop(){ running = false; lib.classList.remove('tour-on'); lib.classList.remove('drawer-open'); if(timer){ clearInterval(timer); timer = null; } }
    if('IntersectionObserver' in window){
      var io = new IntersectionObserver(function(es){ es.forEach(function(e){ e.isIntersecting ? start() : stop(); }); }, { threshold:0.35 });
      io.observe(lib);
    } else { start(); }
    lib.addEventListener('click', function(){ if(running){ next(); reset(); } });
    lib.addEventListener('mouseenter', function(){ if(timer){ clearInterval(timer); timer = null; } });
    lib.addEventListener('mouseleave', function(){ if(running && !timer) reset(); });
    window.addEventListener('resize', function(){ if(running) place(); });
  })();

  // PRICING POPUP — open from any [data-open-pro], close on X / backdrop / Esc
  (function(){
    var nav = document.getElementById('nav');
    // Wire to Memberstack: setAuth('guest' | 'member' | 'pro')
    window.setAuth = function(state){ if(nav) nav.setAttribute('data-auth', state); };

    var modal = document.getElementById('proModal');
    if(!modal) return;
    var buy = modal.querySelector('.pmodal__buy');
    var note = modal.querySelector('.pmodal__note');
    var SIGNUP_URL = 'https://skymotion.cloud/sign-up';
    // members buy in the library: ?checkout=1 opens the CREEM checkout there right away
    var CHECKOUT_URL = 'https://skymotion.cloud/pro-library?checkout=1';
    // On for everyone (launched 23 Dec 2026). window.SM_PRO_UPGRADE_UI = false switches it off;
    // ?proui=0 / ?proui=1 turn it off / on in this tab only.
    function proUiOn(){
      try {
        var q = new URLSearchParams(location.search).get('proui');
        if (q === '1' || q === '0') sessionStorage.setItem('sm_proui', q);
        var tab = sessionStorage.getItem('sm_proui');
        if (tab === '0') return false;
        if (tab === '1') return true;
      } catch(_) {}
      return window.SM_PRO_UPGRADE_UI !== false;
    }
    proUiOn();   // remember ?proui=1 for this tab
    function open(){
      try { if (typeof window.clarity === 'function') window.clarity('event', 'get_pro_clicked'); } catch(_) {}
      // While the popup is off, the buttons open the pricing page, so none of them is dead.
      if (!proUiOn()) { (window.SM_SHOW_PRICING || function(){ location.href = '/pricing'; })(); return; }
      // must register before buying — guests go to sign-up, members to checkout
      // ('loading' resolves to the guest path until Memberstack confirms a member)
      var auth = nav ? nav.getAttribute('data-auth') : 'guest';
      var loggedIn = (auth === 'member' || auth === 'pro');
      if(buy){
        if(!loggedIn){ buy.textContent = 'Sign up to get Pro'; buy.href = SIGNUP_URL; }
        else { buy.textContent = 'Get Pro'; buy.href = CHECKOUT_URL; }
      }
      if(note) note.style.display = loggedIn ? 'none' : '';
      modal.classList.add('open'); modal.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
    }
    function close(){ modal.classList.remove('open'); modal.setAttribute('aria-hidden','true'); document.body.style.overflow=''; }
    document.querySelectorAll('[data-open-pro]').forEach(function(b){ b.addEventListener('click', function(e){ e.preventDefault(); open(); }); });
    modal.querySelectorAll('[data-close]').forEach(function(b){ b.addEventListener('click', close); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && modal.classList.contains('open')) close(); });
  })();

  // AUTH STATE — drive the header from real Memberstack state (guest | member | pro).
  // Reuses the exact Pro-detection logic from the Pro Library (PRO_PLAN_IDS +
  // planConnections check); no custom/fake auth. Memberstack is loaded site-wide,
  // so we poll until its DOM SDK is ready, same as the Library does.
  (function(){
    var PRO_PLAN_IDS = ['pln_skymotion-pro-beta-r8ai0gbb', 'pln_skymotion-pro-pv6f0mwc'];   // beta + paid Pro
    function setState(s){ if (typeof window.setAuth === 'function') window.setAuth(s); }
    function isPro(member){
      var conns = member && member.planConnections;
      return Array.isArray(conns) && conns.some(function(pc){
        if (!pc) return false;
        var id = pc.planId || (pc.plan && pc.plan.id);
        if (PRO_PLAN_IDS.indexOf(id) === -1) return false;
        if (pc.active === false) return false;
        if (pc.status && /cancel|expired|inactive|past_due/i.test(String(pc.status))) return false;
        return true;
      });
    }
    function apply(res){
      var d = res && res.data;
      var m = (d && d.member) || d || (res && res.member) || null;
      // A real logged-in member has an id; logged-out Memberstack resolves data:null.
      if (!m || !m.id) { setState('guest'); return; }
      if (isPro(m)) { setState('pro'); return; }
      setState('member');
      serverPro();   // Pro bought through CREEM is known only to our backend
    }
    function serverPro(){
      var ms = window.$memberstackDom || window.$memberstack;
      if (!ms || typeof ms.getMemberCookie !== 'function') return;
      var api = String(window.SM_API_BASE || 'https://skymotion-backend.onrender.com').replace(/\/$/, '');
      Promise.resolve(ms.getMemberCookie.call(ms)).then(function(r){
        var token = typeof r === 'string' ? r : (r && typeof r.data === 'string') ? r.data : ((r && ((r.data && r.data.token) || r.token)) || '');
        if (!token) return null;
        return fetch(api + '/v1/me/access', { headers: { Authorization: 'Bearer ' + token } })
          .then(function(res){ return res.ok ? res.json() : null; });
      }).then(function(d){ if (d && d.is_pro) setState('pro'); }).catch(function(){});
    }
    function check(){
      var ms = window.$memberstackDom || window.$memberstack;
      if (ms && ms.getCurrentMember){
        ms.getCurrentMember().then(apply).catch(function(){ setState('guest'); });
        return true;
      }
      return false;
    }
    (function resolve(tries){
      if (check()) return;
      if (tries > 0){ setTimeout(function(){ resolve(tries - 1); }, 250); }
      else { setState('guest'); }   // no Memberstack on the page → treat as guest
    })(40);
  })();

  // LOGOUT — real Memberstack logout, then land on "/" in guest state.
  // No dedicated logout page/route; the SDK clears the session in place.
  (function(){
    var btn = document.querySelector('[data-sm-logout]');
    if (!btn) return;
    var LABEL = btn.textContent;
    var busy = false;
    btn.addEventListener('click', function(e){
      e.preventDefault();
      if (busy) return;
      var ms = window.$memberstackDom || window.$memberstack;
      if (!ms || typeof ms.logout !== 'function'){
        console.error('[sm-home] Logout unavailable: Memberstack SDK not found; staying on the page.');
        return;
      }
      busy = true;
      btn.textContent = 'Logging out…';
      btn.setAttribute('aria-busy', 'true');
      Promise.resolve(ms.logout()).then(function(){
        window.location.replace('/');   // landing in guest state
      }).catch(function(err){
        console.error('[sm-home] Logout failed:', err);
        busy = false;
        btn.textContent = LABEL;        // restore "Log out"; do not redirect
        btn.removeAttribute('aria-busy');
      });
    });
  })();

  // CONTACT POPUP — Web3Forms (recipient email never appears in the page)
  (function(){
    var cm = document.getElementById('contactModal');
    if(!cm) return;
    var form = cm.querySelector('#contactForm');
    var msg = cm.querySelector('.cform__msg');
    function open(){ cm.classList.add('open'); cm.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; }
    function close(){ cm.classList.remove('open'); cm.setAttribute('aria-hidden','true'); document.body.style.overflow=''; }
    document.querySelectorAll('[data-open-contact]').forEach(function(b){ b.addEventListener('click', function(e){ e.preventDefault(); open(); }); });
    cm.querySelectorAll('[data-cclose]').forEach(function(b){ b.addEventListener('click', close); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && cm.classList.contains('open')) close(); });
    if(form){
      form.addEventListener('submit', function(e){
        e.preventDefault();
        if(msg){ msg.className = 'cform__msg'; msg.textContent = 'Sending…'; }
        fetch('https://api.web3forms.com/submit', { method:'POST', body:new FormData(form) })
          .then(function(r){ return r.json(); })
          .then(function(res){
            if(res.success){ try { if (typeof window.clarity === 'function') window.clarity('event', 'contact_submitted'); } catch(_) {} if(msg){ msg.className='cform__msg ok'; msg.textContent="Thanks — we'll get back to you soon."; } form.reset(); setTimeout(close, 1900); }
            else { if(msg){ msg.className='cform__msg err'; msg.textContent = res.message || 'Something went wrong. Please try again.'; } }
          })
          .catch(function(){ if(msg){ msg.className='cform__msg err'; msg.textContent='Network error. Please try again.'; } });
      });
    }
  })();

  // Diagnostics: open the page with ?smdebug=1 to see the live state of both background clips.
  (function(){
    if(!/[?&]smdebug=1/.test(location.search)) return;
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:6px;right:6px;bottom:6px;z-index:2147483647;background:rgba(0,0,0,.82);color:#9f9;font:10px/1.35 monospace;padding:6px 8px;border:1px solid #444;border-radius:6px;pointer-events:none;white-space:pre-wrap;';
    document.body.appendChild(box);
    function line(name, v){
      if(!v) return name + ': (none)';
      var cs = getComputedStyle(v.parentNode);
      return name + ': ' + (v.paused ? 'PAUSED' : 'playing') + ' rs=' + v.readyState + ' ns=' + v.networkState +
        ' err=' + (v.error ? v.error.code : '-') + ' t=' + v.currentTime.toFixed(1) + ' ' + v.videoWidth + 'x' + v.videoHeight +
        ' play=' + (v.__smPlay || '-') + ' src=' + (v.currentSrc || '').split('/').slice(-2).join('/') +
        ' | parent filter=' + cs.filter + ' transform=' + (cs.transform === 'none' ? 'none' : 'set') + ' bg=' + cs.backgroundColor;
    }
    setInterval(function(){
      var m = window.matchMedia;
      box.textContent = line('hero', document.querySelector('.hero__video')) + '\n' + line('pro ', document.querySelector('.pro__vid')) +
        '\nmq<=900:' + m('(max-width:900px)').matches + ' coarse:' + m('(hover:none) and (pointer:coarse)').matches +
        ' lowPower?:' + (navigator.connection ? JSON.stringify({sd:navigator.connection.saveData, t:navigator.connection.effectiveType}) : 'n/a') +
        ' vw=' + innerWidth + ' ua=' + navigator.userAgent.replace(/.*\(([^)]*)\).*/, '$1').slice(0, 50);
    }, 500);
  })();

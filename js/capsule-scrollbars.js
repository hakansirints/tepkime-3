/* Layout-free, shared scroll indicators for cards, dialogs and nested panels. */
(function(window, document) {
  'use strict';
  if (!window.ResizeObserver || !window.MutationObserver) return;
  var entries = new Map(), portals = new Map(), pending = new Set(), frame = 0, sequence = 0, root;
  var skip = 'html,body,svg,svg *,canvas,script,style,link,option,.mebi-stepper-track,.welcome-tabs-track';
  var resize = new window.ResizeObserver(function() { schedule(); });
  // The rail sits in a strip reserved beside the content (never over it); touch screens get a
  // slightly wider strip so the capsule is easier to grab.
  var coarse = window.matchMedia ? window.matchMedia('(pointer:coarse)') : {matches:false};
  var IDLE_MS = 1200, FADE_MIN = 120, MORE_MIN = 60;
  function gutter() { return coarse.matches ? 16 : 14; }
  function field(el) { return el.matches('textarea,input,select,[contenteditable]:not([contenteditable="false"])'); }
  function setFlag(entry,name,on) {
    entry.axes.forEach(function(control) { if (on) control.rail.setAttribute(name,''); else control.rail.removeAttribute(name); });
  }
  // A scroll, wheel or drag wakes the capsules for IDLE_MS; then they go quiet again.
  function wake(entry) {
    setFlag(entry,'data-active',true);
    if (entry.more) entry.more.hidden = true;
    clearTimeout(entry.idle);
    entry.idle = setTimeout(function() { setFlag(entry,'data-active',false); schedule(); },IDLE_MS);
  }

  function schedule(node) {
    if (node) pending.add(node);
    if (!frame) frame = window.requestAnimationFrame(flush);
  }
  function overlay(node) { return node.nodeType === 1 ? node.closest('.mebi-capsule-scrollbars') : node.parentElement && node.parentElement.closest('.mebi-capsule-scrollbars'); }
  function portal(el) {
    var dialog=el.closest('dialog');
    if (!dialog) return root;
    if (!portals.has(dialog)) {
      var layer=document.createElement('div'); layer.className='mebi-capsule-scrollbars';
      dialog.appendChild(layer); portals.set(dialog,layer);
    }
    return portals.get(dialog);
  }
  function candidate(el) {
    if (!el.isConnected || el.matches(skip) || overlay(el)) return;
    var css = window.getComputedStyle(el);
    if (/^(auto|scroll)$/.test(css.overflowY) || /^(auto|scroll)$/.test(css.overflowX)) attach(el);
  }
  function scan(node) {
    if (node.nodeType !== 1 || !node.isConnected || overlay(node)) return;
    candidate(node);
    node.querySelectorAll('*').forEach(candidate);
  }
  function attach(el) {
    if (entries.has(el)) return;
    var generatedId = !el.id;
    if (generatedId) el.id = 'mebi-capsule-content-' + (++sequence);
    var entry = {el:el, generatedId:generatedId, id:el.id, axes:[], children:new Set(),portal:portal(el),inlineScroll:[],field:field(el),idle:0,more:null};
    ['scrollbar-width','scrollbar-gutter'].forEach(function(property) {
      entry.inlineScroll.push({property:property,value:el.style.getPropertyValue(property),priority:el.style.getPropertyPriority(property)});
      el.style.setProperty(property,property==='scrollbar-width'?'none':'auto','important');
    });
    // Restored on detach; widened only once the content really scrolls (see reserve()).
    entry.inlineScroll.push({property:'padding-right',value:el.style.getPropertyValue('padding-right'),priority:el.style.getPropertyPriority('padding-right')});
    ['y','x'].forEach(function(axis) {
      var rail = document.createElement('div'), thumb = document.createElement('button');
      rail.className = 'capsule-rail'; rail.dataset.axis = axis; rail.hidden = true;
      if (entry.field) rail.setAttribute('data-field','');
      thumb.type = 'button'; thumb.className = 'capsule-thumb';
      thumb.setAttribute('role','scrollbar'); thumb.setAttribute('aria-controls',el.id);
      thumb.setAttribute('aria-label',axis === 'y' ? 'Kartı dikey kaydır' : 'Kartı yatay kaydır');
      thumb.setAttribute('aria-orientation',axis === 'y' ? 'vertical' : 'horizontal');
      thumb.setAttribute('aria-valuemin','0'); thumb.setAttribute('aria-valuemax','100');
      thumb.setAttribute('aria-valuenow','0');
      rail.appendChild(thumb); entry.portal.appendChild(rail);
      var control = {axis:axis,rail:rail,thumb:thumb,travel:0,max:0,size:0,drag:null};
      entry.axes.push(control); wire(entry,control);
    });
    if (!entry.field) {
      // "↓ Devamı" chip: says there is more below before the first scroll. It is placed in the
      // card's footer bar, never over the content; with no free footer space it is not shown.
      var more = document.createElement('button');
      more.type = 'button'; more.className = 'capsule-more'; more.hidden = true; more.tabIndex = -1;
      more.setAttribute('aria-hidden','true'); more.textContent = '↓ Devamı';
      more.addEventListener('click',function(event) {
        event.preventDefault(); event.stopPropagation();
        el.scrollBy({top:el.clientHeight*.8,behavior:'smooth'});
      });
      entry.portal.appendChild(more); entry.more = more;
      // Edge shades: a crisp line and short shadow where the content continues.
      entry.shades = {};
      ['top','bottom'].forEach(function(side) {
        var shade = document.createElement('div');
        shade.className = 'capsule-shade'; shade.dataset.side = side; shade.hidden = true;
        shade.setAttribute('aria-hidden','true');
        entry.portal.appendChild(shade); entry.shades[side] = shade;
      });
    }
    entry.hover = function(event) { setFlag(entry,'data-hover',event.type === 'mouseenter'); };
    el.addEventListener('mouseenter',entry.hover); el.addEventListener('mouseleave',entry.hover);
    entries.set(el,entry);
    el.classList.add('mebi-capsule-scroller');
    resize.observe(el);
    observeChildren(entry);
  }
  function observeChildren(entry) {
    entry.children.forEach(function(child) {
      if (child.parentElement !== entry.el) { resize.unobserve(child); entry.children.delete(child); }
    });
    Array.from(entry.el.children).forEach(function(child) {
      if (!overlay(child) && !entry.children.has(child)) { entry.children.add(child); resize.observe(child); }
    });
  }
  function detach(entry) {
    resize.unobserve(entry.el);
    entry.children.forEach(function(child) { resize.unobserve(child); });
    entry.axes.forEach(function(control) { control.rail.remove(); });
    if (entry.more) entry.more.remove();
    if (entry.shades) { entry.shades.top.remove(); entry.shades.bottom.remove(); }
    clearTimeout(entry.idle);
    entry.el.removeEventListener('mouseenter',entry.hover); entry.el.removeEventListener('mouseleave',entry.hover);
    entry.el.removeAttribute('data-capsule-edge');
    entry.el.classList.remove('mebi-capsule-scroller');
    entry.inlineScroll.forEach(function(style) {
      if (style.value) entry.el.style.setProperty(style.property,style.value,style.priority);
      else entry.el.style.removeProperty(style.property);
    });
    if (entry.generatedId && entry.el.id === entry.id) entry.el.removeAttribute('id');
    entries.delete(entry.el);
  }
  // Reserve the rail's strip: widen the right padding just enough (kept once added, so the
  // layout never flips back and forth when wrapping changes the content height).
  function reserve(entry,css) {
    var need = gutter()-(parseFloat(css.paddingRight)||0);
    if (need > 0.5) entry.el.style.setProperty('padding-right',((parseFloat(css.paddingRight)||0)+need)+'px','important');
    entry.reserved = gutter();
  }
  // A free spot at the left of the card's footer bar (the next "…footer" after the scroller).
  function footerSlot(el,bounds) {
    var card = (el.parentElement && el.parentElement.closest('dialog,[class*="card"],[class*="panel"],[class*="modal"],#app')) || document.body;
    for (var node = el; node && node !== card && node !== document.body; node = node.parentElement) {
      for (var next = node.nextElementSibling; next; next = next.nextElementSibling) {
        if (!/footer/.test(next.className || '') || !next.getClientRects().length) continue;
        var r = next.getBoundingClientRect(), pad = parseFloat(window.getComputedStyle(next).paddingLeft) || 0;
        var x = Math.max(r.left+pad,bounds.left+4), y = r.top+r.height/2;
        if (r.height < 22 || y > window.innerHeight-6 || x+96 > r.right) return null;
        for (var dx = 0; dx <= 96; dx += 16) {
          var hit = document.elementFromPoint(x+dx,y);
          // Empty space only: the bar itself or a wide layout wrapper, never a box, label or button.
          if (!hit || !next.contains(hit) || hit.closest('button,a,input,select,textarea,label,[role="button"]')) return null;
          if (hit !== next && hit.getBoundingClientRect().width < r.width*.6) return null;
        }
        return {x:x,y:y};
      }
    }
    return null;
  }
  function position(entry) {
    var el = entry.el, css = window.getComputedStyle(el);
    if (!/^(auto|scroll)$/.test(css.overflowY) && !/^(auto|scroll)$/.test(css.overflowX)) { detach(entry); return; }
    entry.axes.forEach(function(control) { control.rail.hidden = true; });
    entry.wantMore = false;
    entry.wantShade = {};
    var edge = '';
    if (!entry.field && /^(auto|scroll)$/.test(css.overflowY) && el.clientHeight >= FADE_MIN) {
      // Soft top/bottom edges tell where the content continues (masked, so any card colour works).
      if (el.scrollTop > 4) edge += 'top ';
      if (el.scrollHeight-el.clientHeight-el.scrollTop > 4) edge += 'bottom';
    }
    edge = edge.trim();
    if ((el.getAttribute('data-capsule-edge')||'') !== edge) { if (edge) el.setAttribute('data-capsule-edge',edge); else el.removeAttribute('data-capsule-edge'); }
    // Rails inside text boxes only show while that box is being written in.
    if (entry.field && document.activeElement !== el) return;
    var rect = el.getBoundingClientRect();
    if (!el.getClientRects().length || css.visibility !== 'visible' || Number(css.opacity) === 0 || rect.width < 24 || rect.height < 24) return;
    var bounds = {left:Math.max(0,rect.left),right:Math.min(window.innerWidth,rect.right),
      top:Math.max(0,rect.top),bottom:Math.min(window.innerHeight,rect.bottom)};
    for (var parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      var style = window.getComputedStyle(parent);
      if (style.visibility !== 'visible' || Number(style.opacity) === 0) return;
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        var clip = parent.getBoundingClientRect();
        if (style.overflowX !== 'visible') { bounds.left=Math.max(bounds.left,clip.left); bounds.right=Math.min(bounds.right,clip.right); }
        if (style.overflowY !== 'visible') { bounds.top=Math.max(bounds.top,clip.top); bounds.bottom=Math.min(bounds.bottom,clip.bottom); }
      }
    }
    if (bounds.right-bounds.left < 24 || bounds.bottom-bounds.top < 24) return;
    // Coordinates are measured in the viewport, but a layer inside a dialog is positioned from the
    // dialog's own box (the dialog is its containing block): shift by the layer's origin.
    var origin = entry.portal.getBoundingClientRect(), ox = origin.left, oy = origin.top;
    if (entry.shades && edge) {
      var inner = {left:Math.max(bounds.left,rect.left+el.clientLeft),right:Math.min(bounds.right,rect.left+el.clientLeft+el.clientWidth)};
      ['top','bottom'].forEach(function(side) {
        if (edge.indexOf(side) < 0) return;
        var top = side === 'top' ? rect.top+el.clientTop : rect.top+el.clientTop+el.clientHeight-7;
        // Only on the scroller's own edge, where it is in front (not under another card).
        if (top < bounds.top-1 || top+7 > bounds.bottom+1) return;
        var hit = document.elementFromPoint((inner.left+inner.right)/2,side === 'top' ? top+3 : top+4);
        if (!hit || !(hit === el || el.contains(hit))) return;
        entry.shades[side].style.cssText = 'left:'+(inner.left-ox)+'px;top:'+(top-oy)+'px;width:'+(inner.right-inner.left)+'px;';
        entry.wantShade[side] = true;
      });
    }
    var vertical = /^(auto|scroll)$/.test(css.overflowY) && el.scrollHeight-el.clientHeight > 1;
    var horizontal = /^(auto|scroll)$/.test(css.overflowX) && el.scrollWidth-el.clientWidth > 1;
    var W = gutter();
    if (vertical && !entry.field && entry.reserved !== W) { reserve(entry,css); return; }
    entry.axes.forEach(function(control) {
      var y = control.axis === 'y';
      if (!(y ? vertical : horizontal)) return;
      // Don't move an off-screen edge onto unrelated visible content.
      if (y ? rect.right > bounds.right+1 : rect.bottom > bounds.bottom+1) return;
      var start = y ? bounds.top+5 : bounds.left+5;
      var length = (y ? bounds.bottom-bounds.top : bounds.right-bounds.left)-10-((y ? horizontal : vertical) ? 9 : 0);
      var cross = y ? rect.right-el.clientLeft-W : rect.bottom-el.clientTop-W;
      if (length < 24) return;
      var hit = document.elementFromPoint(y ? cross+W/2 : start+length/2,y ? start+length/2 : cross+W/2);
      if (!hit || !(hit === el || el.contains(hit))) return;
      if (y && entry.more && el.scrollTop <= 4 && el.clientHeight >= MORE_MIN && el.scrollHeight-el.clientHeight > 24 && !control.rail.hasAttribute('data-active')) {
        var slot = footerSlot(el,bounds);
        if (slot) { entry.more.style.cssText = 'left:'+(slot.x-ox)+'px;top:'+(slot.y-oy)+'px;'; entry.wantMore = true; }
      }
      var viewport = y ? el.clientHeight : el.clientWidth;
      var total = y ? el.scrollHeight : el.scrollWidth;
      control.max = total-viewport;
      control.size = Math.min(length,Math.max(32,length*viewport/total));
      control.travel = length-control.size;
      var offset = y ? el.scrollTop : Math.abs(el.scrollLeft);
      var ratio = Math.max(0,Math.min(1,offset/control.max));
      control.rail.style.cssText = y ? 'left:'+(cross-ox)+'px;top:'+(start-oy)+'px;height:'+length+'px;' : 'left:'+(start-ox)+'px;top:'+(cross-oy)+'px;width:'+length+'px;';
      control.thumb.style.cssText = (y ? 'height:' : 'width:')+control.size+'px;transform:translate'+(y?'Y':'X')+'('+control.travel*ratio+'px);';
      control.thumb.setAttribute('aria-valuenow',Math.round(ratio*100));
      control.rail.hidden = false;
    });
  }
  function flush() {
    frame = 0;
    var nodes = Array.from(pending); pending.clear();
    nodes.forEach(scan);
    // Hide our hit targets while checking which card is actually in front.
    root.style.visibility = 'hidden';
    portals.forEach(function(layer) { layer.style.visibility='hidden'; });
    entries.forEach(function(entry) {
      if (!entry.el.isConnected) detach(entry);
      else {
        observeChildren(entry); position(entry);
        // Toggle the chip only on a real change, so its entry animation does not restart every frame.
        if (entry.more && entry.more.hidden === !!entry.wantMore) entry.more.hidden = !entry.wantMore;
        if (entry.shades) ['top','bottom'].forEach(function(side) {
          var want = !!(entry.wantShade && entry.wantShade[side]);
          if (entry.shades[side].hidden === want) entry.shades[side].hidden = !want;
        });
      }
    });
    root.style.visibility = '';
    portals.forEach(function(layer,dialog) {
      layer.style.visibility='';
      if (!layer.childElementCount || !dialog.isConnected) { layer.remove(); portals.delete(dialog); }
    });
  }
  function move(entry,control,value) {
    value = Math.max(0,Math.min(control.max,value));
    if (control.axis === 'y') entry.el.scrollTop=value;
    else entry.el.scrollLeft=window.getComputedStyle(entry.el).direction==='rtl' ? -value : value;
    schedule();
  }
  function current(entry,control) { return control.axis === 'y' ? entry.el.scrollTop : Math.abs(entry.el.scrollLeft); }
  function wire(entry,control) {
    var rail = control.rail, thumb = control.thumb, y = control.axis === 'y';
    thumb.addEventListener('pointerdown',function(event) {
      if (event.button !== 0 || event.isPrimary === false) return;
      event.preventDefault(); event.stopPropagation();
      control.drag = {id:event.pointerId,point:y?event.clientY:event.clientX,scroll:current(entry,control)};
      thumb.setPointerCapture(event.pointerId); rail.setAttribute('data-dragging','');
      thumb.focus({preventScroll:true});
    });
    thumb.addEventListener('pointermove',function(event) {
      var drag = control.drag;
      if (!drag || drag.id !== event.pointerId || !control.travel) return;
      move(entry,control,drag.scroll+((y?event.clientY:event.clientX)-drag.point)*control.max/control.travel);
    });
    function end(event) {
      if (control.drag && event.pointerId === control.drag.id) { control.drag=null; rail.removeAttribute('data-dragging'); }
    }
    thumb.addEventListener('pointerup',end); thumb.addEventListener('pointercancel',end); thumb.addEventListener('lostpointercapture',end);
    rail.addEventListener('pointerdown',function(event) {
      if (event.target !== rail || event.button !== 0 || !control.travel) return;
      event.preventDefault(); event.stopPropagation();
      var rect=rail.getBoundingClientRect(),point=(y?event.clientY-rect.top:event.clientX-rect.left)-control.size/2;
      move(entry,control,point/control.travel*control.max);
    });
    thumb.addEventListener('keydown',function(event) {
      var page=(y?entry.el.clientHeight:entry.el.clientWidth)*.85;
      var steps={ArrowDown:36,ArrowUp:-36,ArrowRight:36,ArrowLeft:-36,PageDown:page,PageUp:-page,' ':event.shiftKey?-page:page,Home:-Infinity,End:Infinity};
      if (!(event.key in steps)) return;
      event.preventDefault(); event.stopPropagation();
      move(entry,control,event.key==='Home'?0:event.key==='End'?control.max:current(entry,control)+steps[event.key]);
    });
    rail.addEventListener('wheel',function(event) {
      event.preventDefault();
      var delta = y ? event.deltaY : event.deltaX || event.deltaY;
      var scale = event.deltaMode===1?16:event.deltaMode===2?(y?entry.el.clientHeight:entry.el.clientWidth):1;
      move(entry,control,current(entry,control)+delta*scale);
    },{passive:false});
  }
  function init() {
    root=document.createElement('div'); root.id='mebiCapsuleScrollbars'; root.className='mebi-capsule-scrollbars'; document.body.appendChild(root);
    new window.MutationObserver(function(records) {
      records.forEach(function(record) {
        if (overlay(record.target)) return;
        if (record.type==='childList') record.addedNodes.forEach(function(node) { if (node.nodeType===1) pending.add(node); });
        else if (record.type==='attributes') {
          if (record.attributeName==='class') {
            // Our marker is the only class change on initial attachment.
            if ((record.oldValue||'').replace(/\bmebi-capsule-scroller\b/g,'').trim() !== (record.target.getAttribute('class')||'').replace(/\bmebi-capsule-scroller\b/g,'').trim()) pending.add(record.target);
          } else if (record.target.nodeType===1 && !entries.has(record.target)) candidate(record.target);
        }
      });
      if (records.some(function(record) { return !overlay(record.target); })) schedule();
    }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['class','style','hidden','open']});
    document.addEventListener('scroll',function(event) { var entry = entries.get(event.target); if (entry) wake(entry); schedule(); },true);
    document.addEventListener('focusin',function() { schedule(); },true);
    document.addEventListener('focusout',function() { schedule(); },true);
    if (coarse.addEventListener) coarse.addEventListener('change',function() { schedule(); });
    document.addEventListener('input',function() { schedule(); },true);
    document.addEventListener('transitionend',function() { schedule(); },true);
    document.addEventListener('animationend',function() { schedule(); },true);
    window.addEventListener('resize',function() { schedule(document.body); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize',function() { schedule(); });
      window.visualViewport.addEventListener('scroll',function() { schedule(); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function() { schedule(); });
    schedule(document.body);
  }
  window.MebiCapsuleScrollbars={refresh:function() { if (root) schedule(document.body); }};
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})(window,document);

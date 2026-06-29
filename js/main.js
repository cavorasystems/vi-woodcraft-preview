(function () {
  'use strict';
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* ── page-load reveal ── */
  window.addEventListener('load', () => document.body.classList.remove('is-loading'));
  // safety net
  setTimeout(() => document.body.classList.remove('is-loading'), 1200);

  /* ── current year ── */
  const yr = $('#year'); if (yr) yr.textContent = new Date().getFullYear();

  /* ── nav scrolled state ── */
  const nav = $('#main-nav');
  const onNav = () => { if (nav) nav.classList.toggle('scrolled', window.scrollY > 24); };
  onNav();
  window.addEventListener('scroll', onNav, { passive: true });

  /* ── mobile menu ── */
  const toggle = $('#nav-toggle');
  const menu = $('#mobile-menu');
  if (toggle && menu) {
    const close = () => {
      document.body.classList.remove('menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
    };
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('menu-open');
      toggle.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-hidden', String(!open));
    });
    $$('a', menu).forEach((a) => a.addEventListener('click', close));
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  /* ── reveal on scroll ── */
  const reveals = $$('.reveal');
  reveals.forEach((el, i) => el.style.setProperty('--i', (i % 6)));
  if ('IntersectionObserver' in window && !prefersReduced) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in-view'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in-view'));
  }

  /* ── hide scroll cue after first scroll ── */
  const cue = $('#scroll-cue');
  if (cue) {
    window.addEventListener('scroll', () => {
      cue.style.opacity = window.scrollY > 80 ? '0' : '1';
    }, { passive: true });
  }

  /* ── SCROLLYTELLING: "The Making" ── */
  const scrolly = $('.scrolly');
  if (scrolly) {
    const frames = $$('.scrolly-frame', scrolly);
    const steps  = $$('.scrolly-step', scrolly);
    const bar    = $('#scrolly-bar');
    const total  = Math.min(frames.length, steps.length);
    let current  = -1;

    const setActive = (idx) => {
      if (idx === current) return;
      // laser sweep on transition (desktop, motion ok)
      if (current !== -1 && !prefersReduced) {
        scrolly.classList.remove('lasing');
        void scrolly.offsetWidth; // reflow to restart animation
        scrolly.classList.add('lasing');
      }
      current = idx;
      frames.forEach((f, i) => f.classList.toggle('is-active', i === idx));
      steps.forEach((s, i) => s.classList.toggle('is-active', i === idx));
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      const rect = scrolly.getBoundingClientRect();
      const vh = window.innerHeight;
      const span = scrolly.offsetHeight - vh;       // scrollable distance within section
      const scrolled = Math.min(Math.max(-rect.top, 0), span);
      const p = span > 0 ? scrolled / span : 0;      // 0..1 across the whole section
      if (bar) bar.style.width = (p * 100) + '%';
      // map progress to a step index (evenly divided, with a little bias so the
      // last step holds while the section is still pinned)
      let idx = Math.floor(p * total);
      if (idx >= total) idx = total - 1;
      if (idx < 0) idx = 0;
      setActive(idx);
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    setActive(0);
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  /* ── gallery filters (gallery.html) ── */
  const filterBar = $('#gallery-filters');
  if (filterBar) {
    const chips = $$('button', filterBar);
    const items = $$('.gal-item');
    const apply = (cat) => {
      chips.forEach((c) => c.classList.toggle('active', c.dataset.cat === cat));
      items.forEach((it) => {
        it.style.display = (cat === 'all' || it.dataset.cat === cat) ? '' : 'none';
      });
    };
    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn) apply(btn.dataset.cat);
    });
    // honor #category arriving from the homepage collection cards
    const hash = (location.hash || '').replace('#', '');
    if (hash && chips.some((c) => c.dataset.cat === hash)) apply(hash);
  }

  /* ── contact form ──
     If the form carries a Formspree ID (data-formspree), submit straight to the
     client's inbox via AJAX. Until then (preview mode) it falls back to opening
     the visitor's email app, so the form always "works" in a demo. */
  const form = $('#contact-form');
  if (form) {
    const okNote  = $('#form-ok');
    const errNote = $('#form-err');
    const btn     = $('#form-submit');
    const reset   = () => { if (okNote) okNote.hidden = true; if (errNote) errNote.hidden = true; };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      reset();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const data = new FormData(form);
      const id = (form.dataset.formspree || '').trim();

      // ── Preview mode: no live endpoint yet → mailto handoff ──
      if (!id) {
        const name = (data.get('name') || '').toString().trim();
        const email = (data.get('email') || '').toString().trim();
        const subject = (data.get('_subject') || 'Custom piece enquiry').toString().trim();
        const message = (data.get('message') || '').toString().trim();
        const body = `Name: ${name}%0AEmail: ${email}%0A%0A${encodeURIComponent(message)}`;
        window.location.href = `mailto:sales@viwoodcraft.com?subject=${encodeURIComponent(subject)}&body=${body}`;
        if (okNote) okNote.hidden = false;
        return;
      }

      // ── Live mode: POST to Formspree ──
      if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
      try {
        const res = await fetch(`https://formspree.io/f/${id}`, {
          method: 'POST', body: data, headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          form.reset();
          if (okNote) okNote.hidden = false;
        } else { throw new Error('bad status'); }
      } catch (err) {
        if (errNote) errNote.hidden = false;
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = 'Send Enquiry'; }
      }
    });
  }
})();

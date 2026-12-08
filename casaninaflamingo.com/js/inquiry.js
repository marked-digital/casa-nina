/* ============================================================================
   Casa Nina Flamingo — availability enquiry form (book.html)

   Sends the form in the background to a form-to-email service (Web3Forms)
   and shows the result inline, so the guest never leaves the page or opens
   their mail app. The service emails the enquiry to the address the access
   key was issued for, with the guest's email as the reply-to.

   · The access key lives in data-access-key on the form. It is a public key
     by design (it can only send TO the villa's inbox), so it is safe in HTML.
   · No key yet, or JavaScript off: the form's own action (mailto:) still
     works, exactly as before.
   · A hidden "botcheck" field is a honeypot: bots fill it, people never see it.
   · The January rate (window.CN_JANUARY_RATE, set in main.js): when the stay
     includes January-rate nights, the subject line ends "· January rate", the
     email gains an Offer line, and generate_lead carries offer=january_rate.
   · 2026-12-08, mobile drop-off work:
     - Our own checks replace the browser's validation popups (form.noValidate
       is set here only, so the mailto fallback keeps native checks): a message
       under each problem field, and the page scrolls to the first one. Name,
       guests, and an email or WhatsApp number are needed; an email, if given,
       must look like one.
     - Draft: what the guest types (and the calendar dates) is kept in
       localStorage "cn_inquiry_draft" for 30 days and filled back in on their
       next visit; cleared once the request is sent.
     - Phones: the Message box opens from an "Add a message" link (CSS hides
       the box only while .has-message-toggle is set and it is not opened).
     - New GA4 events (the existing ones are unchanged):
         inquiry_error   error_type: missing_guests, missing_name, invalid_email,
                         missing_contact, send_failed (+ error_message)
         inquiry_abandon once per page view, when the page is hidden or left
                         after the guest touched the form without sending it:
                         last_field, fields_filled, has_dates, errors_shown
         inquiry_draft_restored  a saved draft was filled back in
   ============================================================================ */
(function () {
  'use strict';
  var form = document.getElementById('availabilityForm');
  if (!form) return;
  var key = form.getAttribute('data-access-key');
  var endpoint = form.getAttribute('data-endpoint') || 'https://api.web3forms.com/submit';
  if (!key) return;                                    // unconfigured: keep the mailto fallback
  form.noValidate = true;                              // our inline messages replace the browser's popups

  var button = form.querySelector('button[type="submit"]');
  var status = document.createElement('p');
  status.className = 'form-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  button.parentNode.insertBefore(status, button.nextSibling);

  function show(kind, html) { status.className = 'form-status is-' + kind; status.innerHTML = html; }
  function val(id) { var el = form.querySelector('#' + id); return el ? el.value.trim() : ''; }
  function digits(id) { return val(id).replace(/\D/g, ''); }
  function track(name, params) { if (typeof gtag === 'function') gtag('event', name, params); }
  function fire(el, type) { var ev = document.createEvent('Event'); ev.initEvent(type, true, true); el.dispatchEvent(ev); }

  var sent = false, started = false, reported = false, lastField = '', errorsShown = 0;

  /* ---------- inline errors ---------- */
  function addDescribedBy(el, id) {
    var ids = (el.getAttribute('aria-describedby') || '').split(' ');
    if (ids.indexOf(id) < 0) ids.push(id);
    el.setAttribute('aria-describedby', ids.join(' ').replace(/^\s+/, ''));
  }
  function removeDescribedBy(el, id) {
    var ids = (el.getAttribute('aria-describedby') || '').split(' '), out = [];
    for (var i = 0; i < ids.length; i++) if (ids[i] && ids[i] !== id) out.push(ids[i]);
    if (out.length) el.setAttribute('aria-describedby', out.join(' ')); else el.removeAttribute('aria-describedby');
  }
  /* key: guests | name | email | contact. after: the element the message goes after. */
  function setError(key, msg, after, inputs) {
    var id = 'err-' + key, p = document.getElementById(id);
    if (!p) {
      p = document.createElement('p'); p.className = 'field-error'; p.id = id;
      after.parentNode.insertBefore(p, after.nextSibling);
    }
    p.textContent = msg;
    for (var i = 0; i < inputs.length; i++) { inputs[i].setAttribute('aria-invalid', 'true'); addDescribedBy(inputs[i], id); }
  }
  function clearError(key) {
    var id = 'err-' + key, p = document.getElementById(id);
    if (!p) return;
    p.parentNode.removeChild(p);
    var marked = form.querySelectorAll('[aria-describedby~="' + id + '"]');
    for (var i = 0; i < marked.length; i++) {
      removeDescribedBy(marked[i], id);
      if (!/\berr-/.test(marked[i].getAttribute('aria-describedby') || '')) marked[i].removeAttribute('aria-invalid');
    }
  }
  function validate() {
    var guestsEl = form.querySelector('#guests'), nameEl = form.querySelector('#name');
    var emailEl = form.querySelector('#email'), phoneEl = form.querySelector('#phone-input');
    var contactRow = emailEl.parentNode.parentNode;     /* the .form-row holding email and phone */
    var problems = [];
    clearError('guests'); clearError('name'); clearError('email'); clearError('contact');
    if (!val('guests')) problems.push(['guests', 'missing_guests', 'Please choose the number of guests.', guestsEl, [guestsEl]]);
    if (!val('name')) problems.push(['name', 'missing_name', 'Please add your name.', nameEl, [nameEl]]);
    var hasEmail = !!val('email'), hasPhone = !!(val('phone') || digits('phone-input'));
    if (hasEmail && emailEl.validity && emailEl.validity.typeMismatch) {
      problems.push(['email', 'invalid_email', 'Please check your email address.', emailEl, [emailEl]]);
    } else if (!hasEmail && !hasPhone) {
      problems.push(['contact', 'missing_contact', 'Please add an email or a WhatsApp number so we can reply.', contactRow, [emailEl, phoneEl]]);
    }
    for (var i = 0; i < problems.length; i++) {
      setError(problems[i][0], problems[i][2], problems[i][3], problems[i][4]);
      track('inquiry_error', { error_type: problems[i][1] });
      errorsShown++;
    }
    if (!problems.length) return true;
    status.className = 'form-status'; status.innerHTML = '';
    var first = problems[0][4][0];
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { first.focus({ preventScroll: true }); } catch (err) { first.focus(); }
    return false;
  }
  /* Errors clear as soon as the field is put right. */
  function recheck(t) {
    if (!t || !t.id) return;
    if (t.id === 'guests' && val('guests')) clearError('guests');
    if (t.id === 'name' && val('name')) clearError('name');
    if (t.id === 'email') {
      if (!val('email') || !(t.validity && t.validity.typeMismatch)) clearError('email');
      if (val('email')) clearError('contact');
    }
    if (t.id === 'phone-input' && digits('phone-input')) clearError('contact');
  }

  /* ---------- "Add a message" (phones) ---------- */
  var reveal = form.querySelector('[data-reveal-message]');
  var messageEl = form.querySelector('#message');
  function openMessage(focus) {
    form.className += /\bis-message-open\b/.test(form.className) ? '' : ' is-message-open';
    if (reveal) reveal.hidden = true;
    if (focus && messageEl) messageEl.focus();
  }
  if (reveal && messageEl && form.querySelector('.form-group--message')) {
    form.className += ' has-message-toggle';
    reveal.hidden = false;
    reveal.addEventListener('click', function () { openMessage(true); });
  }

  /* ---------- draft: kept on the guest's own device ---------- */
  var DRAFT = 'cn_inquiry_draft', DRAFT_AGE = 30 * 24 * 60 * 60 * 1000;
  var DRAFT_FIELDS = ['guests', 'option', 'name', 'email', 'message', 'checkin', 'checkout'];
  function saveDraft() {
    if (sent) return;
    var d = { ts: Date.now() };
    for (var i = 0; i < DRAFT_FIELDS.length; i++) { var v = val(DRAFT_FIELDS[i]); if (v) d[DRAFT_FIELDS[i]] = v; }
    if (digits('phone-input')) d.phone = val('phone') || val('phone-input');
    var flex = form.querySelector('[name="dates_flexible"]');
    if (flex && flex.checked) d.flexible = true;
    var any = d.guests || d.name || d.email || d.message || d.phone || d.checkin;
    try {
      if (any) window.localStorage.setItem(DRAFT, JSON.stringify(d));
      else window.localStorage.removeItem(DRAFT);
    } catch (err) { /* storage unavailable */ }
  }
  function clearDraft() { try { window.localStorage.removeItem(DRAFT); } catch (err) { /* storage unavailable */ } }
  function restoreDraft() {
    var d = null;
    try { d = JSON.parse(window.localStorage.getItem(DRAFT)); } catch (err) { return; }
    if (!d || typeof d !== 'object' || typeof d.ts !== 'number') return;
    if (Date.now() - d.ts > DRAFT_AGE) { clearDraft(); return; }
    var restored = false;
    function put(id, v) {
      var el = form.querySelector('#' + id);
      if (!el || !v || el.value) return;
      if (el.tagName === 'SELECT') {
        for (var i = 0; i < el.options.length; i++) if (el.options[i].value === v) { el.value = v; restored = true; }
        return;
      }
      el.value = v; restored = true;
    }
    put('guests', d.guests); put('name', d.name); put('email', d.email); put('message', d.message);
    /* a link such as book.html?option=half has already chosen the option: it wins */
    if (d.option && !/[?&]option=/.test(location.search)) {
      var opt = form.querySelector('#option');
      if (opt && opt.value !== d.option && (d.option === 'full' || d.option === 'half')) { opt.value = d.option; fire(opt, 'change'); }
    }
    var phoneEl = form.querySelector('#phone-input');
    if (d.phone && phoneEl && !phoneEl.value) {
      var iti = window.intlTelInput && window.intlTelInput.getInstance ? window.intlTelInput.getInstance(phoneEl) : null;
      if (iti && iti.setNumber) iti.setNumber(d.phone); else phoneEl.value = d.phone;
      fire(phoneEl, 'input'); restored = true;               /* book.html's sync fills #phone and #phone-country */
    }
    /* dates: only stays that have not started yet; the calendar redraws from the change event */
    var inEl = form.querySelector('#checkin'), outEl = form.querySelector('#checkout');
    var now = new Date(), today = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
    if (d.checkin && inEl && outEl && !inEl.value && d.checkin >= today) {
      inEl.value = d.checkin;
      outEl.value = d.checkout && d.checkout > d.checkin ? d.checkout : '';
      fire(inEl, 'change'); restored = true;
    }
    var flex = form.querySelector('[name="dates_flexible"]');
    if (d.flexible && flex && !flex.checked) { flex.checked = true; restored = true; }
    if (d.message) openMessage(false);
    if (restored) track('inquiry_draft_restored', {});
  }
  restoreDraft();

  /* ---------- where guests stop ---------- */
  function fieldName(t) {
    if (t.type === 'submit') return 'submit';
    if (t.hasAttribute && t.hasAttribute('data-reveal-message')) return 'add_message';
    if (t.id === 'phone-input') return 'phone';
    if (/iti/.test(t.id || '') || (t.closest && t.closest('.iti'))) return 'phone_country';
    return t.name || t.id || t.tagName.toLowerCase();
  }
  function filledCount() {
    var n = 0, ids = ['guests', 'name', 'email', 'phone-input', 'message'];
    for (var i = 0; i < ids.length; i++) if (val(ids[i])) n++;
    return n;
  }
  function reportAbandon() {
    if (!started || sent || reported) return;
    reported = true;
    track('inquiry_abandon', {
      last_field: lastField, fields_filled: filledCount(), has_dates: val('checkin') ? 'yes' : 'no',
      errors_shown: errorsShown, transport_type: 'beacon'
    });
  }
  form.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || t.name === 'botcheck' || t === form) return;
    started = true; lastField = fieldName(t);
  });
  form.addEventListener('input', function (e) { recheck(e.target); saveDraft(); });
  form.addEventListener('change', function (e) { recheck(e.target); saveDraft(); });
  var calendar = document.getElementById('availability-calendar');
  if (calendar) calendar.addEventListener('click', function () { setTimeout(saveDraft, 0); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { saveDraft(); reportAbandon(); }
  });
  window.addEventListener('pagehide', function () { saveDraft(); reportAbandon(); });

  function nice(iso) { if (!iso) return ''; var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    started = true;
    /* Name, guests, and an email or WhatsApp number. #phone is filled from #phone-input
       on submit (book.html); the raw input is checked too. */
    if (!validate()) return;
    if (form.querySelector('[name="botcheck"]') && form.querySelector('[name="botcheck"]').checked) return;

    var option = form.querySelector('#option');
    var optionLabel = option ? option.options[option.selectedIndex].text : '';
    var flexEl = form.querySelector('[name="dates_flexible"]');
    var flexible = !!(flexEl && flexEl.checked);
    var dates = val('checkin') && val('checkout') ? nice(val('checkin')) + ' to ' + nice(val('checkout')) : (flexible ? 'flexible dates' : 'dates not given');
    var jr = window.CN_JANUARY_RATE, jrNights = 0, nights = 0;
    if (jr && jr.active && val('checkin') && val('checkout')) {
      var ci = val('checkin').split('-'), co = val('checkout').split('-');
      var inD = new Date(+ci[0], +ci[1] - 1, +ci[2]), outD = new Date(+co[0], +co[1] - 1, +co[2]);
      jrNights = jr.nightsIn(inD, outD);
      nights = Math.round((outD - inD) / 86400000);
    }
    var payload = {
      access_key: key,
      subject: 'Availability request: ' + dates + ' (' + (val('option') === 'half' ? 'Half Casa' : 'Full Casa') + ')' + (jrNights ? ' \u00b7 January rate' : ''),
      from_name: 'Casa Nina Flamingo website',
      'Check-in': val('checkin') || '—',
      'Check-out': val('checkout') || '—',
      'Dates flexible': flexible ? 'Yes' : 'No',
      'Guests': val('guests') || '—',
      'Option': optionLabel,
      'Name': val('name'),
      'Email': val('email') || '—',
      'WhatsApp / phone': val('phone') || '—',
      'Country': val('phone-country') || '—',
      'Message': val('message') || '—',
      'Page': location.href.split('#')[0]
    };
    if (val('email')) payload.replyto = val('email');   /* email is optional now: no empty reply-to */
    if (jrNights) {
      payload['Offer'] = 'January rate: ' + jrNights + ' of ' + nights + ' nights at ' +
        jr.usd(val('option') === 'half' ? jr.half : jr.full) + ' USD';
    }
    /* Ad-click attribution (hidden fields filled by js/tracking.js): send the non-empty ones. */
    var attribution = form.querySelectorAll('input[type="hidden"][data-attribution]');
    for (var i = 0; i < attribution.length; i++) {
      if (attribution[i].value) payload[attribution[i].name] = attribution[i].value;
    }

    button.disabled = true; var label = button.textContent; button.textContent = 'Sending…';
    show('sending', 'Sending your request…');

    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok && d && d.success, data: d }; }); })
      .then(function (res) {
        if (!res.ok) throw new Error((res.data && res.data.message) || 'send failed');
        var leadParams = { method: "web3forms", form_id: "booking_inquiry" };
        if (jrNights) leadParams.offer = "january_rate";
        if (typeof gtag === "function") gtag("event", "generate_lead", leadParams);
        if (typeof gtag === "function") gtag("event", "conversion", { send_to: "AW-18503477410/k6sqCPGW864dEKLRkvdE" });
        sent = true; clearDraft();
        form.reset();
        /* Replace the form with a thank-you panel where it stood, and bring it into view. */
        var thanks = document.createElement('div');
        thanks.className = 'form-thanks'; thanks.setAttribute('role', 'status'); thanks.setAttribute('tabindex', '-1');
        thanks.innerHTML =
          '<p class="xp-eyebrow xp-eyebrow--center">Request received</p>' +
          '<h3 class="form-thanks__title">Thank you. Your request is on its way.</h3>' +
          '<p class="form-thanks__text">We reply personally, usually the same day and always within 24 hours. If your plans are moving quickly, you can also reach us on ' +
          '<a href="https://wa.me/16473284929" data-location="form_thanks" target="_blank" rel="noopener">WhatsApp</a>.</p>';
        form.parentNode.insertBefore(thanks, form);
        form.hidden = true;
        thanks.scrollIntoView({ behavior: 'smooth', block: 'center' });
        thanks.focus({ preventScroll: true });
      })
      .catch(function (err) {
        track('inquiry_error', { error_type: 'send_failed', error_message: String((err && err.message) || '').slice(0, 100) });
        var mailto = form.getAttribute('action') || 'mailto:info@casaninaflamingo.com';
        show('error', 'Sorry, that did not send. Please try again, or <a href="' + mailto + '" data-location="form_error">email us directly</a> and we will reply personally.');
      })
      .then(function () { button.disabled = false; button.textContent = label; });
  });
})();

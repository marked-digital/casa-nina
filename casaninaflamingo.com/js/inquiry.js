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
   ============================================================================ */
(function () {
  'use strict';
  var form = document.getElementById('availabilityForm');
  if (!form) return;
  var key = form.getAttribute('data-access-key');
  var endpoint = form.getAttribute('data-endpoint') || 'https://api.web3forms.com/submit';
  if (!key) return;                                    // unconfigured: keep the mailto fallback

  var button = form.querySelector('button[type="submit"]');
  var status = document.createElement('p');
  status.className = 'form-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  button.parentNode.insertBefore(status, button.nextSibling);

  function show(kind, html) { status.className = 'form-status is-' + kind; status.innerHTML = html; }
  function val(id) { var el = form.querySelector('#' + id); return el ? el.value.trim() : ''; }
  function nice(iso) { if (!iso) return ''; var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    /* Email and WhatsApp are each optional, but we need one of them to reply. #phone is
       filled from #phone-input on submit (book.html); the raw input is checked too. */
    if (!val('email') && !val('phone') && !val('phone-input').replace(/\D/g, '')) {
      show('error', 'Please add an email or a WhatsApp number so we can reply.');
      return;
    }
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
      .catch(function () {
        var mailto = form.getAttribute('action') || 'mailto:info@casaninaflamingo.com';
        show('error', 'Sorry, that did not send. Please try again, or <a href="' + mailto + '" data-location="form_error">email us directly</a> and we will reply personally.');
      })
      .then(function () { button.disabled = false; button.textContent = label; });
  });
})();

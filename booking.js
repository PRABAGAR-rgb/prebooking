/* =========================================================
   8. BOOKING FLOW — stepper + panels
   ========================================================= */
const STEP_ORDER = [1, 2, 3, 4, 5, 6];
function goToStep(step) {
  state.currentStep = step;
  renderStepper();
  renderPanels();
  updateSummary();
}
function renderStepper() {
  $$('.step').forEach(el => {
    const s = Number(el.dataset.step);
    el.classList.toggle('active', s === state.currentStep);
    el.classList.toggle('completed', s < state.currentStep);
  });
}
function renderPanels() {
  $('#panelNoMovie').hidden = !!state.movie;
  $('#panelTheatre').hidden = !(state.movie && state.currentStep === 2);
  $('#panelSeats').hidden = !(state.movie && state.currentStep === 3);
  $('#panelFood').hidden = !(state.movie && state.currentStep === 4);
  $('#panelDetails').hidden = !(state.movie && state.currentStep === 5);
  $('#panelTicket').hidden = !(state.movie && state.currentStep === 6);

  if (state.movie && state.currentStep === 2) renderTheatreStep();
  if (state.movie && state.currentStep === 3) renderSeatStep();
  if (state.movie && state.currentStep === 4) renderFoodStep();
  if (state.movie && state.currentStep === 5) renderDetailsStep();
}

/* ---- Step 2: Theatre & Showtime ---- */
function nextDates(n = 5) {
  const out = [];
  const today = new Date();
  for (let i = 0; i < n; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    out.push(d);
  }
  return out;
}
function renderTheatreStep() {
  const theatreSel = $('#theatreSelect');
  if (!theatreSel.dataset.filled) {
    theatreSel.innerHTML = THEATRES.map(t => `<option value="${t}">${t}</option>`).join('');
    theatreSel.dataset.filled = '1';
    theatreSel.addEventListener('change', () => { state.theatre = theatreSel.value; });
  }
  theatreSel.value = state.theatre;

  const dateRow = $('#dateRow');
  const dates = nextDates(6);
  if (!state.date) state.date = dates[0].toISOString().slice(0, 10);
  dateRow.innerHTML = dates.map(d => {
    const iso = d.toISOString().slice(0, 10);
    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    const dayNum = d.getDate();
    const monthName = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    return `<div class="date-chip ${state.date === iso ? 'selected' : ''}" data-date="${iso}">
      <strong>${dayNum}</strong><span>${d.getTime() === dates[0].getTime() ? 'TODAY' : dayName + ' · ' + monthName}</span>
    </div>`;
  }).join('');
  $$('.date-chip', dateRow).forEach(chip => chip.addEventListener('click', () => {
    state.date = chip.dataset.date; state.selectedSeats = [];
    renderTheatreStep(); validateTheatreStep(); updateSummary();
  }));

  const showRow = $('#showtimeRow');
  showRow.innerHTML = SHOWTIMES.map(t => `<div class="chip ${state.showtime === t ? 'selected' : ''}" data-time="${t}">${t}</div>`).join('');
  $$('.chip', showRow).forEach(chip => chip.addEventListener('click', () => {
    state.showtime = chip.dataset.time; state.selectedSeats = [];
    renderTheatreStep(); validateTheatreStep(); updateSummary();
  }));

  validateTheatreStep();
}
function validateTheatreStep() {
  $('#toSeatsBtn').disabled = !(state.theatre && state.date && state.showtime);
}
$('#toSeatsBtn')?.addEventListener('click', () => goToStep(3));

/* ---- Step 3: Seats ---- */
function renderSeatCategoryChips() {
  const row = $('#categoryRow');
  row.innerHTML = SEAT_CATEGORIES.map(c => `
    <div class="chip ${state.category === c.id ? 'selected' : ''}" data-cat="${c.id}">
      ${c.label}<small>${fmtMoney(c.price)}</small>
    </div>`).join('');
  $$('.chip', row).forEach(chip => chip.addEventListener('click', () => {
    state.category = chip.dataset.cat;
    renderSeatCategoryChips();
    updateSummary();
  }));
}

function getSeatMapData() {
  const key = showKey();
  const locks = getSeatLocks();
  const bookedFromLocks = new Set(locks[key] || []);

  // deterministic blocked seats (fixed maintenance seats) per show
  const rand = seededRandom(key + '_blocked');
  const blocked = new Set();
  const totalSeats = ROWS.length * COLS;
  const blockedCount = Math.floor(totalSeats * 0.03);
  while (blocked.size < blockedCount) {
    const r = ROWS[Math.floor(rand() * ROWS.length)];
    const c = 1 + Math.floor(rand() * COLS);
    blocked.add(`${r}${c}`);
  }

  // deterministic pre-booked seats (simulating other customers) per show
  const rand2 = seededRandom(key + '_booked');
  const preBooked = new Set();
  const preBookedCount = Math.floor(totalSeats * 0.12);
  while (preBooked.size < preBookedCount) {
    const r = ROWS[Math.floor(rand2() * ROWS.length)];
    const c = 1 + Math.floor(rand2() * COLS);
    const id = `${r}${c}`;
    if (!blocked.has(id)) preBooked.add(id);
  }

  return { blocked, booked: new Set([...preBooked, ...bookedFromLocks]) };
}

function renderSeatStep() {
  renderSeatCategoryChips();
  const { blocked, booked } = getSeatMapData();
  const mapEl = $('#seatMap');
  mapEl.innerHTML = ROWS.map(row => {
    let cells = `<span class="seat-row__label">${row}</span>`;
    for (let c = 1; c <= COLS; c++) {
      const id = `${row}${c}`;
      let cls = 'available';
      if (blocked.has(id)) cls = 'blocked';
      else if (booked.has(id)) cls = 'booked';
      else if (state.selectedSeats.includes(id)) cls = 'selected';
      const gap = c === 5 ? '<span class="seat-gap"></span>' : '';
      cells += `<div class="seat ${cls}" data-seat="${id}" ${cls === 'booked' || cls === 'blocked' ? 'aria-disabled="true"' : 'tabindex="0"'} aria-label="Seat ${id} ${cls}">${c}</div>${gap}`;
    }
    return `<div class="seat-row">${cells}</div>`;
  }).join('');

  $$('.seat.available, .seat.selected', mapEl).forEach(seat => {
    seat.addEventListener('click', () => toggleSeat(seat.dataset.seat));
    seat.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSeat(seat.dataset.seat); } });
  });

  validateSeatStep();
}

function toggleSeat(seatId) {
  const idx = state.selectedSeats.indexOf(seatId);
  if (idx >= 0) {
    state.selectedSeats.splice(idx, 1);
    toast('info', 'Seat removed', `${seatId} deselected.`);
  } else {
    if (state.selectedSeats.length >= MAX_SEATS) {
      toast('error', 'Max seats reached', `You can select up to ${MAX_SEATS} seats per booking.`);
      return;
    }
    state.selectedSeats.push(seatId);
    toast('success', 'Seat selected', `${seatId} added to your booking.`);
  }
  renderSeatStep();
  updateSummary();
}
function validateSeatStep() {
  $('#toFoodBtn').disabled = state.selectedSeats.length === 0;
}
$('#toFoodBtn')?.addEventListener('click', () => goToStep(4));

/* ---- Step 4: Food ---- */
function renderFoodStep() {
  const grid = $('#foodGrid');
  grid.innerHTML = FOOD_ITEMS.map(f => {
    const qty = state.food[f.id] || 0;
    return `
    <div class="food-item">
      <div class="food-item__icon"><i class="fa-solid ${f.icon}"></i></div>
      <div class="food-item__info"><strong>${f.name}</strong><span>${fmtMoney(f.price)}</span></div>
      <div class="stepper-ctrl">
        <button data-act="dec" data-id="${f.id}" aria-label="Decrease ${f.name} quantity">−</button>
        <span>${qty}</span>
        <button data-act="inc" data-id="${f.id}" aria-label="Increase ${f.name} quantity">+</button>
      </div>
    </div>`;
  }).join('');

  grid.addEventListener('click', foodClickHandler);
}
function foodClickHandler(e) {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.dataset.id;
  const current = state.food[id] || 0;
  if (btn.dataset.act === 'inc') state.food[id] = Math.min(current + 1, 20);
  else state.food[id] = Math.max(current - 1, 0);
  if (state.food[id] === 0) delete state.food[id];
  renderFoodStep();
  updateSummary();
}
$('#toDetailsBtn')?.addEventListener('click', () => goToStep(5));

/* ---- Step 5: Details, Coupon, Payment ---- */
function renderDetailsStep() {
  $('#custName').value = state.customer.name;
  $('#custEmail').value = state.customer.email;
  $('#custPhone').value = state.customer.phone;
  $('#custAge').value = state.customer.age;
  $('#custGender').value = state.customer.gender;

  const row = $('#paymentRow');
  row.innerHTML = PAYMENT_METHODS.map(p => `
    <div class="payment-option ${state.paymentMethod === p.id ? 'selected' : ''}" data-method="${p.id}">
      <i class="fa-solid ${p.icon}"></i>${p.label}
    </div>`).join('');
  $$('.payment-option', row).forEach(opt => opt.addEventListener('click', () => {
    state.paymentMethod = opt.dataset.method;
    renderDetailsStep();
  }));

  if (state.coupon) {
    $('#couponInput').value = state.coupon.code;
    showCouponFeedback(true, `${state.coupon.code} applied — ${COUPONS[state.coupon.code].label}`);
  }
}

const validators = {
  custName: (v) => v.trim().length >= 2 ? '' : 'Enter your full name.',
  custEmail: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Enter a valid email address.',
  custPhone: (v) => /^[6-9]\d{9}$/.test(v) ? '' : 'Enter a valid 10-digit mobile number.',
  custAge: (v) => { const n = Number(v); return (Number.isInteger(n) && n >= 1 && n <= 120) ? '' : 'Age must be between 1 and 120.'; },
  custGender: (v) => v ? '' : 'Please select a gender.',
};

function validateField(id) {
  const el = $('#' + id);
  const err = validators[id](el.value);
  const field = el.closest('.form-field');
  field.classList.toggle('invalid', !!err);
  $('#err-' + id).textContent = err;
  return !err;
}

function initFormValidation() {
  Object.keys(validators).forEach(id => {
    const el = $('#' + id);
    el.addEventListener('input', () => { state.customer[id.replace('cust', '').toLowerCase()] = el.value; validateField(id); });
    el.addEventListener('blur', () => validateField(id));
    el.addEventListener('change', () => { state.customer[id.replace('cust', '').toLowerCase()] = el.value; validateField(id); });
  });
}
function validateAllFields() {
  return Object.keys(validators).map(validateField).every(Boolean);
}

function showCouponFeedback(ok, msg) {
  const el = $('#couponFeedback');
  el.textContent = msg;
  el.className = `coupon-feedback ${ok ? 'success' : 'error'}`;
}
$('#applyCouponBtn')?.addEventListener('click', () => {
  const code = $('#couponInput').value.trim().toUpperCase();
  if (!code) { showCouponFeedback(false, 'Enter a coupon code.'); return; }
  const coupon = COUPONS[code];
  if (!coupon) {
    state.coupon = null;
    showCouponFeedback(false, 'Invalid coupon code.');
    toast('error', 'Coupon invalid', `"${code}" is not a valid coupon.`);
    updateSummary();
    return;
  }
  state.coupon = { code, ...coupon };
  showCouponFeedback(true, `${code} applied — ${coupon.label}`);
  toast('success', 'Coupon applied', `${coupon.label} on your booking.`);
  updateSummary();
});

$('#payBtn')?.addEventListener('click', handlePayment);
function handlePayment() {
  const validForm = validateAllFields();
  if (!validForm) { toast('error', 'Fix the errors', 'Please correct the highlighted fields.'); return; }
  if (!state.paymentMethod) { toast('error', 'Select payment method', 'Choose how you would like to pay.'); return; }

  const btn = $('#payBtn');
  btn.classList.add('is-loading');
  btn.disabled = true;
  btn.innerHTML = `<span class="btn-label"><i class="fa-solid fa-lock"></i> Continue to Pay</span><span class="spinner"><i class="fa-solid fa-circle-notch"></i></span>`;

  setTimeout(() => {
    completeBooking();
    btn.classList.remove('is-loading');
    btn.disabled = false;
    btn.innerHTML = `<span class="btn-label"><i class="fa-solid fa-lock"></i> Continue to Pay</span>`;
  }, 1300);
}

/* =========================================================
   11. COMPLETE BOOKING → TICKET
   ========================================================= */
function generateBookingId() {
  const now = new Date();
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `CB-${ymd}-${uid()}`;
}

function completeBooking() {
  const pricing = computePricing();
  const key = showKey();
  const locks = getSeatLocks();
  locks[key] = [...new Set([...(locks[key] || []), ...state.selectedSeats])];
  saveSeatLocks(locks);

  const booking = {
    bookingId: generateBookingId(),
    movie: { id: state.movie.id, name: state.movie.name, icon: state.movie.icon, hue: state.movie.hue, genre: state.movie.genre, language: state.movie.language, duration: state.movie.duration },
    theatre: state.theatre,
    date: state.date,
    showtime: state.showtime,
    screen: 1 + (Math.abs(hashCode(showKey())) % 8),
    seats: [...state.selectedSeats],
    seatCategory: state.category,
    customer: { ...state.customer },
    food: Object.entries(state.food).map(([id, qty]) => ({ item: FOOD_ITEMS.find(f => f.id === id).name, qty })),
    pricing,
    couponApplied: state.coupon ? state.coupon.code : null,
    paymentMethod: state.paymentMethod,
    status: 'Upcoming',
    createdAt: new Date().toISOString(),
  };

  const bookings = getBookings();
  bookings.unshift(booking);
  saveBookings(bookings);

  state.lastTicket = booking;
  toast('success', 'Payment successful', `Booking ${booking.bookingId} confirmed.`);
  toast('success', 'Booking confirmed', `${booking.seats.length} seat(s) for ${booking.movie.name}.`);

  goToStep(6);
  renderTicket(booking, '#ticketMount');
  renderBookingsList();
}
function hashCode(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) { h = (h << 5) - h + str.charCodeAt(i); h |= 0; }
  return h;
}

/* ---- Ticket rendering (reusable for step 6 and My Bookings modal) ---- */
function ticketHTML(booking) {
  const dateLabel = new Date(booking.date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
  return `
  <div class="ticket">
    <div class="ticket__top">
      <div class="ticket__poster" style="background: hsl(${booking.movie.hue});"><i class="fa-solid ${booking.movie.icon}"></i></div>
      <div>
        <h4>${booking.movie.name}</h4>
        <span>${booking.movie.genre} · ${booking.movie.language} · ${booking.movie.duration}</span>
      </div>
      <span class="ticket__status">${booking.status === 'Upcoming' ? 'PAID' : booking.status.toUpperCase()}</span>
    </div>
    <div class="ticket__perforation"><span class="ticket__notch left"></span><span class="ticket__notch right"></span></div>
    <div class="ticket__body">
      <div class="ticket__grid">
        <div class="ticket__field"><span>Customer</span><strong>${booking.customer.name || '—'}</strong></div>
        <div class="ticket__field"><span>Theatre</span><strong>${booking.theatre}</strong></div>
        <div class="ticket__field"><span>Date &amp; Time</span><strong>${dateLabel}, ${booking.showtime}</strong></div>
        <div class="ticket__field"><span>Screen</span><strong>Screen ${booking.screen}</strong></div>
        <div class="ticket__field"><span>Seats (${booking.seatCategory})</span><strong>${booking.seats.join(', ')}</strong></div>
        <div class="ticket__field"><span>Payment</span><strong>${booking.paymentMethod || '—'}</strong></div>
      </div>
      <div class="ticket__codes">
        <div class="ticket__qr"></div>
        <div class="ticket__barcode"></div>
        <div class="ticket__amount"><span>Total Paid</span><strong>${fmtMoney(booking.pricing.total)}</strong></div>
      </div>
      <div class="ticket__bookingid">BOOKING ID: ${booking.bookingId}</div>
    </div>
  </div>`;
}
function renderTicket(booking, mountSelector) {
  $(mountSelector).innerHTML = ticketHTML(booking);
}

$('#printTicketBtn')?.addEventListener('click', () => window.print());
$('#newBookingBtn')?.addEventListener('click', () => {
  state.movie = null; state.date = null; state.showtime = null; state.selectedSeats = [];
  state.food = {}; state.coupon = null; state.paymentMethod = null;
  renderMovieGrid();
  goToStep(1);
  document.getElementById('movies').scrollIntoView({ behavior: 'smooth' });
});

/* Back buttons (delegated). data-back="1-2" routes to the theatre/showtime panel (step 2). */
document.addEventListener('click', (e) => {
  const backBtn = e.target.closest('[data-back]');
  if (!backBtn) return;
  const val = backBtn.dataset.back;
  goToStep(val === '1-2' ? 2 : Number(val));
});

/* =========================================================
   12. MY BOOKINGS
   ========================================================= */
function renderBookingsList() {
  const bookings = getBookings();
  const list = $('#bookingsList');
  $('#bookingsEmptyState').hidden = bookings.length !== 0;
  list.innerHTML = bookings.map(b => `
    <div class="booking-row" data-id="${b.bookingId}">
      <div class="booking-row__poster" style="background: hsl(${b.movie.hue});"><i class="fa-solid ${b.movie.icon}"></i></div>
      <div class="booking-row__main">
        <strong>${b.movie.name}</strong>
        <div class="booking-row__meta">${b.bookingId} · ${new Date(b.date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })} · ${b.showtime} · Seats: ${b.seats.join(', ')}</div>
      </div>
      <span class="status-badge status-badge--${b.status}">${b.status}</span>
      <div class="booking-row__total">${fmtMoney(b.pricing.total)}</div>
      <div class="booking-row__actions">
        <button class="row-btn" data-action="view" title="View ticket" aria-label="View ticket"><i class="fa-solid fa-eye"></i></button>
        <button class="row-btn" data-action="rebook" title="Rebook" aria-label="Rebook"><i class="fa-solid fa-rotate"></i></button>
        <button class="row-btn danger" data-action="cancel" title="Cancel booking" aria-label="Cancel booking" ${b.status !== 'Upcoming' ? 'disabled style="opacity:.35;cursor:not-allowed;"' : ''}><i class="fa-solid fa-trash"></i></button>
      </div>
    </div>
  `).join('');

  list.addEventListener('click', bookingsListHandler);
}

function bookingsListHandler(e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const row = btn.closest('.booking-row');
  const id = row.dataset.id;
  const bookings = getBookings();
  const booking = bookings.find(b => b.bookingId === id);
  if (!booking) return;

  if (btn.dataset.action === 'view') openTicketModal(booking);
  if (btn.dataset.action === 'rebook') rebookFlow(booking);
  if (btn.dataset.action === 'cancel') cancelBooking(booking);
}

function openTicketModal(booking) {
  const overlay = $('#modalOverlay');
  const content = $('#modalContent');
  content.innerHTML = `<button class="modal-close" id="modalCloseBtn" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>${ticketHTML(booking)}`;
  overlay.hidden = false;
  $('#modalCloseBtn').addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
}
function closeModal() { $('#modalOverlay').hidden = true; $('#modalContent').innerHTML = ''; }

function rebookFlow(booking) {
  const movie = MOVIES.find(m => m.id === booking.movie.id);
  if (!movie) { toast('error', 'Movie unavailable', 'This movie is no longer in the catalog.'); return; }
  state.movie = movie;
  state.theatre = booking.theatre;
  state.date = new Date().toISOString().slice(0, 10);
  state.showtime = null;
  state.category = booking.seatCategory;
  state.selectedSeats = [];
  state.food = {};
  state.coupon = null;
  state.paymentMethod = null;
  state.customer = { ...booking.customer };
  renderMovieGrid();
  goToStep(2);
  document.getElementById('booking').scrollIntoView({ behavior: 'smooth' });
  toast('info', 'Rebooking started', `${movie.name} — pick a new date & showtime.`);
}

function cancelBooking(booking) {
  if (booking.status !== 'Upcoming') return;
  if (!confirm(`Cancel booking ${booking.bookingId}? This will release your seats.`)) return;
  const bookings = getBookings();
  const idx = bookings.findIndex(b => b.bookingId === booking.bookingId);
  if (idx === -1) return;
  bookings[idx].status = 'Cancelled';
  saveBookings(bookings);

  // release seats
  const key = `${booking.movie.id}_${booking.theatre}_${booking.date}_${booking.showtime}`.replace(/\s+/g, '');
  const locks = getSeatLocks();
  if (locks[key]) {
    locks[key] = locks[key].filter(s => !booking.seats.includes(s));
    saveSeatLocks(locks);
  }

  renderBookingsList();
  toast('success', 'Booking cancelled', `Seats for ${booking.movie.name} have been released.`);
}


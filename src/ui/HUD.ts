import type { GameOverReason } from '../Game.ts';
import type { Order } from '../systems/DeliverySystem.ts';
import type { LevelInfo, LevelType } from '../systems/LevelManager.ts';

export class HUD {
  private container: HTMLElement;
  private titleEl: HTMLElement | null = null;
  private tutorialEl: HTMLElement | null = null;
  private gameOverEl: HTMLElement | null = null;
  private winEl: HTMLElement | null = null;
  private appOverlay: HTMLElement | null = null;
  private orderSelectEl: HTMLElement | null = null;
  private notificationsEl: HTMLElement;
  private noiseEl: HTMLElement | null = null;
  private speedEl: HTMLElement | null = null;
  private damageEl: HTMLElement | null = null;
  private popupContainer: HTMLElement;
  private tutorialPage = 0;
  private activeTimers: number[] = [];

  constructor(
    private onStart: () => void,
    private onRestart: () => void
  ) {
    this.container = document.getElementById('hud')!;

    // Notifications container
    this.notificationsEl = document.createElement('div');
    this.notificationsEl.className = 'notifications';
    this.container.appendChild(this.notificationsEl);

    // Crazy Taxi-style popup container
    this.popupContainer = document.createElement('div');
    this.popupContainer.className = 'popup-container';
    this.container.appendChild(this.popupContainer);
  }

  showTitle(): void {
    this.clearAll();
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'title-screen';
    this.titleEl.innerHTML = `
      <div class="title-bg">
        <div class="title-app-bar">
          <span class="title-version">v6.6.6</span>
          <span class="title-signal">NO SIGNAL</span>
        </div>
        <h1 class="title-logo">DOOM<span class="title-dash">DASH</span></h1>
        <div class="title-tagline">DELIVER OR DIE TRYING</div>
        <div class="title-rating">
          <span class="star-filled">&#9733;&#9733;&#9733;&#9733;</span><span class="star-empty">&#9733;</span>
          <span class="title-rating-text">4.1 &mdash; 2.3M reviews</span>
        </div>
        <div class="title-blurb">
          "Be your own boss in the gig economy!<br>
          Flexible hours. Competitive pay.<br>
          Minor zombie risk."
        </div>
        <div class="title-buttons">
          <button id="start-btn">ACCEPT TERMS &amp; START SHIFT</button>
          <button id="level-select-btn" class="secondary">SELECT DELIVERY ZONE</button>
          <button id="howto-btn" class="secondary">DRIVER ONBOARDING</button>
        </div>
        <div class="title-tos">
          By tapping START you agree to the DOOMDASH Independent<br>
          Contractor Agreement (1,247 pages) including but not limited<br>
          to: liability waiver, arbitration clause, non-compete,<br>
          and voluntary organ donor enrollment.
        </div>
        <div class="title-controls">
          <span>WASD</span> Drive &nbsp;&middot;&nbsp;
          <span>SPACE</span> Brake &nbsp;&middot;&nbsp;
          <span>H</span> Horn
        </div>
      </div>
    `;
    this.container.appendChild(this.titleEl);

    this.titleEl.querySelector('#start-btn')!.addEventListener('click', () => {
      this.onStart();
    });
    this.titleEl.querySelector('#level-select-btn')?.addEventListener('click', () => {
      // Trigger level select - this will be handled by Game.ts
      document.dispatchEvent(new CustomEvent('showLevelSelect'));
    });
    this.titleEl.querySelector('#howto-btn')!.addEventListener('click', () => {
      this.showTutorial();
    });
  }

  private showTutorial(): void {
    // Hide title, show tutorial
    this.titleEl?.remove();
    this.titleEl = null;

    this.tutorialPage = 0;
    this.tutorialEl = document.createElement('div');
    this.tutorialEl.className = 'tutorial-screen';
    this.container.appendChild(this.tutorialEl);
    this.renderTutorialPage();
  }

  private readonly tutorialPages = [
    {
      title: 'WELCOME TO DOOMDASH',
      subtitle: 'Mandatory Driver Onboarding Module',
      icon: '&#128666;',
      body: `You are an independent contractor delivering food across the
        Greater Metropolitan Exclusion Zone. Accept orders, pick up food
        from restaurants, and deliver to customers. On time. Every time.
        <div class="tut-hint">The app doesn't care about your excuses.</div>`,
    },
    {
      title: 'THE ROUTE',
      subtitle: 'How Deliveries Work',
      icon: '&#9654;',
      body: `<div class="tut-steps">
        <div class="tut-step"><span class="tut-num">1</span> Choose an order from two options</div>
        <div class="tut-step"><span class="tut-num">2</span> Drive to the restaurant (follow the <span style="color:#00ff66">green arrow</span>)</div>
        <div class="tut-step"><span class="tut-num">3</span> Pick up the food</div>
        <div class="tut-step"><span class="tut-num">4</span> Deliver to the customer (follow the <span style="color:#ff8800">orange arrow</span>)</div>
        <div class="tut-step"><span class="tut-num">5</span> Repeat until you reach 5 stars or die</div>
      </div>`,
    },
    {
      title: 'NOISE KILLS',
      subtitle: 'Silence Is Survival',
      icon: '&#9835;',
      body: `Your car makes noise. The faster you drive, the louder you are.
        Braking and collisions are even louder. Your horn? Extremely loud.
        <div class="tut-meter">
          <span style="color:#00e5a0">Coasting = quiet</span> &nbsp;
          <span style="color:#ffaa00">Speed = medium</span> &nbsp;
          <span style="color:#ff2244">Brake/crash = LOUD</span>
        </div>
        <div class="tut-hint">Watch the noise meter in the bottom right.</div>`,
    },
    {
      title: 'THE FIGURES',
      subtitle: 'Do Not Wake Them',
      icon: '&#9760;',
      body: `The people standing motionless in the streets are not statues.
        They're dormant. Noise wakes them up. When one wakes, nearby
        ones wake too &mdash; chain reaction.
        <div class="tut-warning">If 3 or more surround your car, your shift ends. Permanently.</div>
        <div class="tut-hint">They'll calm down if you get far enough away. Stay quiet.</div>`,
    },
    {
      title: 'YOUR RATING',
      subtitle: 'The Algorithm Sees All',
      icon: '&#9733;',
      body: `You start at <span style="color:#ffaa00">3.0 stars</span>.
        On-time deliveries raise your rating. Missed deadlines drop it.
        <div class="tut-warning">Two consecutive missed deliveries below 3 stars = account deactivated.</div>
        Reach <span style="color:#ffaa00">5.0 stars</span> to unlock the
        <strong>VIP order</strong> &mdash; complete it to finish your shift.
        <div class="tut-hint">Higher star tiers pay more but have tighter deadlines and more zombies.</div>`,
    },
    {
      title: 'SURVIVAL TIPS',
      subtitle: 'From Drivers Who Lived',
      icon: '&#128161;',
      body: `<div class="tut-tips">
        <div class="tut-tip"><span style="color:#00e5a0">&#9654;</span> Coast through zombie-heavy areas. Release the gas.</div>
        <div class="tut-tip"><span style="color:#ffaa00">&#9654;</span> The GPS arrow and minimap show your destination.</div>
        <div class="tut-tip"><span style="color:#ff2244">&#9654;</span> The horn wakes everything nearby. Use it to clear a path &mdash; or to make things much worse.</div>
        <div class="tut-tip"><span style="color:#00e5ff">&#9654;</span> Rival drivers create noise too. Avoid their chaos.</div>
        <div class="tut-tip"><span style="color:#ff8800">&#9654;</span> Near misses with dormant zombies give you bonus points.</div>
      </div>`,
    },
  ];

  private renderTutorialPage(): void {
    if (!this.tutorialEl) return;
    const page = this.tutorialPages[this.tutorialPage];
    const isLast = this.tutorialPage === this.tutorialPages.length - 1;
    const isFirst = this.tutorialPage === 0;

    this.tutorialEl.innerHTML = `
      <div class="tut-container">
        <div class="tut-progress">
          <span class="tut-progress-label">ONBOARDING MODULE</span>
          <span class="tut-progress-dots">
            ${this.tutorialPages.map((_, i) =>
              `<span class="tut-dot ${i === this.tutorialPage ? 'active' : i < this.tutorialPage ? 'done' : ''}"></span>`
            ).join('')}
          </span>
          <span class="tut-progress-num">${this.tutorialPage + 1}/${this.tutorialPages.length}</span>
        </div>
        <div class="tut-icon">${page.icon}</div>
        <h2 class="tut-title">${page.title}</h2>
        <div class="tut-subtitle">${page.subtitle}</div>
        <div class="tut-body">${page.body}</div>
        <div class="tut-nav">
          ${!isFirst ? '<button class="tut-btn" id="tut-prev">BACK</button>' : '<div></div>'}
          ${isLast
            ? '<button class="tut-btn primary" id="tut-start">START SHIFT</button>'
            : '<button class="tut-btn primary" id="tut-next">NEXT</button>'}
        </div>
        <button class="tut-skip" id="tut-skip">${isLast ? '' : 'SKIP ONBOARDING'}</button>
      </div>
    `;

    this.tutorialEl.querySelector('#tut-prev')?.addEventListener('click', () => {
      this.tutorialPage--;
      this.renderTutorialPage();
    });
    this.tutorialEl.querySelector('#tut-next')?.addEventListener('click', () => {
      this.tutorialPage++;
      this.renderTutorialPage();
    });
    this.tutorialEl.querySelector('#tut-start')?.addEventListener('click', () => {
      this.tutorialEl?.remove();
      this.tutorialEl = null;
      this.onStart();
    });
    this.tutorialEl.querySelector('#tut-skip')?.addEventListener('click', () => {
      this.tutorialEl?.remove();
      this.tutorialEl = null;
      this.onStart();
    });
  }

  showPlaying(): void {
    this.clearAll();

    // App overlay - designed to look like a phone notification panel
    this.appOverlay = document.createElement('div');
    this.appOverlay.className = 'app-overlay';
    this.appOverlay.innerHTML = `
      <div class="app-header">
        <div class="app-logo">DOOMDASH</div>
        <div class="app-status">ONLINE</div>
      </div>
      <div class="order-info">
        <div class="order-phase">AWAITING ORDER</div>
        <div class="order-detail">Stand by for assignment...</div>
      </div>
      <div class="app-stats">
        <div class="stat">
          <div class="stat-label">RATING</div>
          <div class="stat-value stars-val">&#9733; 3.0</div>
        </div>
        <div class="stat">
          <div class="stat-label">EARNINGS</div>
          <div class="stat-value earnings-val">$0</div>
        </div>
      </div>
    `;
    this.container.appendChild(this.appOverlay);

    // Noise indicator - redesigned as a sound wave meter
    this.noiseEl = document.createElement('div');
    this.noiseEl.className = 'noise-indicator';
    this.noiseEl.innerHTML = `
      <div class="noise-icon">&#9835;</div>
      <div class="noise-meter">
        <div class="noise-bar"><div class="noise-bar-fill" style="width: 0%"></div></div>
      </div>
      <div class="noise-label">QUIET</div>
    `;
    this.container.appendChild(this.noiseEl);

    // Speed display
    this.speedEl = document.createElement('div');
    this.speedEl.className = 'speed-display';
    this.speedEl.innerHTML = `<span class="speed-num">0</span><span class="speed-unit">MPH</span>`;
    this.container.appendChild(this.speedEl);

    // Damage meter
    this.damageEl = document.createElement('div');
    this.damageEl.className = 'damage-indicator';
    this.damageEl.innerHTML = `
      <div class="damage-label">DMG</div>
      <div class="damage-meter">
        <div class="damage-bar-fill" style="width: 0%"></div>
      </div>
    `;
    this.container.appendChild(this.damageEl);

    // Controller status indicator
    const controllerStatus = document.createElement('div');
    controllerStatus.className = 'controller-indicator';
    controllerStatus.id = 'controller-indicator';
    controllerStatus.innerHTML = '🎮 Checking...';
    this.container.appendChild(controllerStatus);
  }

  showGameOver(reason: GameOverReason, earnings: number): void {
    this.clearAll();
    this.gameOverEl = document.createElement('div');
    this.gameOverEl.className = 'game-over';

    if (reason === 'destroyed') {
      this.gameOverEl.innerHTML = `
        <div class="go-screen">
          <div class="go-glitch">VEHICLE TOTALED</div>
          <div class="go-divider"></div>
          <div class="go-body">
            <div class="go-icon">&#128165;</div>
            <p>Your vehicle has been classified as "beyond economical repair."</p>
            <p class="go-small">Per your Independent Contractor Agreement, vehicle
            maintenance is your responsibility. DOOMDASH is not liable for damage
            sustained during deliveries, including but not limited to: collisions
            with infrastructure, undead pedestrians, or rival contractors.</p>
            <div class="go-stat-row">
              <div class="go-stat">
                <div class="go-stat-label">FINAL EARNINGS</div>
                <div class="go-stat-value">$${earnings}</div>
              </div>
              <div class="go-stat">
                <div class="go-stat-label">VEHICLE</div>
                <div class="go-stat-value go-red">TOTALED</div>
              </div>
            </div>
            <p class="go-footnote">A tow truck has been dispatched. ETA: 4-6 business days.</p>
          </div>
          <button id="restart-btn">LEASE NEW VEHICLE</button>
        </div>
      `;
    } else if (reason === 'zombies') {
      this.gameOverEl.innerHTML = `
        <div class="go-screen">
          <div class="go-glitch">ROUTE TERMINATED</div>
          <div class="go-divider"></div>
          <div class="go-body">
            <div class="go-icon">&#9760;</div>
            <p>Your delivery has been reassigned to another driver.</p>
            <p class="go-small">A replacement contractor is en route to your last known location.
            Per Section 12.4 of your Independent Contractor Agreement,
            DOOMDASH assumes no liability for workplace hazards including
            but not limited to: reanimated remains, structural collapse,
            rival drivers, or existential dread.</p>
            <div class="go-stat-row">
              <div class="go-stat">
                <div class="go-stat-label">FINAL EARNINGS</div>
                <div class="go-stat-value">$${earnings}</div>
              </div>
              <div class="go-stat">
                <div class="go-stat-label">STATUS</div>
                <div class="go-stat-value go-red">DECEASED</div>
              </div>
            </div>
            <p class="go-footnote">Your account will remain active for 30 days in case of miraculous recovery.</p>
          </div>
          <button id="restart-btn">CREATE NEW ACCOUNT</button>
        </div>
      `;
    } else {
      this.gameOverEl.innerHTML = `
        <div class="go-screen deactivated">
          <div class="go-corp-header">
            <div class="go-corp-logo">DD</div>
            <div class="go-corp-text">DOOMDASH TRUST &amp; SAFETY</div>
          </div>
          <div class="go-divider"></div>
          <div class="go-body">
            <div class="go-subject">RE: Your Account Status</div>
            <p>Hi there,</p>
            <p>After careful review by our fully automated performance system,
            your account has been <strong>permanently deactivated</strong> due to
            failure to meet Community Delivery Standards&trade;.</p>
            <p class="go-small">This decision was generated algorithmically and is final.
            If you believe this is an error, please submit a support ticket.
            Average response time: 6&ndash;8 weeks. Current queue: 14,892 tickets.</p>
            <div class="go-stat-row">
              <div class="go-stat">
                <div class="go-stat-label">TOTAL EARNED</div>
                <div class="go-stat-value">$${earnings}</div>
              </div>
              <div class="go-stat">
                <div class="go-stat-label">ACCOUNT</div>
                <div class="go-stat-value go-red">TERMINATED</div>
              </div>
            </div>
            <p class="go-footnote">We wish you the best in your future endeavors.
            <br>(This message was auto-generated. Please do not reply.)</p>
          </div>
          <button id="restart-btn">APPEAL DECISION</button>
        </div>
      `;
    }

    this.container.appendChild(this.gameOverEl);
    this.gameOverEl.querySelector('#restart-btn')!.addEventListener('click', () => {
      this.onRestart();
    });
  }

  showWin(earnings: number, deliveries: number, stars: number, nextLevel?: LevelType | null, totalEarnings?: number): void {
    this.clearAll();
    this.winEl = document.createElement('div');
    this.winEl.className = 'win-screen';

    // Calculate satirical deductions
    const platformFee = Math.floor(earnings * 0.28);
    const serviceFee = 4.99;
    const safetyFee = 2.99;
    const zombieInsurance = 45.00;
    const vehicleDepr = 12.50;
    const appMaintenance = 1.99;
    const surgeRecal = 8.75;
    const communityFund = 3.00;
    const techFee = 6.99;
    const convenienceCharge = 2.49;
    const totalDeductions = platformFee + serviceFee + safetyFee + zombieInsurance +
      vehicleDepr + appMaintenance + surgeRecal + communityFund + techFee + convenienceCharge;
    const netPay = Math.max(0, earnings - totalDeductions);

    // Level unlock message
    let unlockMessage = '';
    if (nextLevel) {
      const levelNames: Record<LevelType, string> = {
        city: 'Doom City',
        beach: 'Sunset Beach',
        mountain: 'Pine Peak',
      };
      unlockMessage = `<div class="win-unlock">🎉 NEW LOCATION UNLOCKED: ${levelNames[nextLevel]}! 🎉</div>`;
    }

    this.winEl.innerHTML = `
      <div class="win-container">
        <div class="win-header">
          <div class="win-badge">VIP</div>
          <h2>SHIFT COMPLETE</h2>
          <div class="win-subtitle">Congratulations, valued contractor!</div>
        </div>

        <div class="win-payslip">
          <div class="payslip-header">
            <span>DOOMDASH PAY STATEMENT</span>
            <span class="payslip-date">TONIGHT</span>
          </div>

          <div class="payslip-section">
            <div class="payslip-row highlight">
              <span>Deliveries Completed</span>
              <span>${deliveries}</span>
            </div>
            <div class="payslip-row highlight">
              <span>Customer Rating</span>
              <span>${'&#9733;'.repeat(Math.floor(stars))} ${stars.toFixed(1)}</span>
            </div>
            <div class="payslip-row gross">
              <span>GROSS EARNINGS</span>
              <span>$${earnings.toFixed(2)}</span>
            </div>
          </div>

          <div class="payslip-section deductions">
            <div class="payslip-section-title">DEDUCTIONS</div>
            <div class="payslip-row"><span>Platform Fee (28%)</span><span>-$${platformFee.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Service Fee</span><span>-$${serviceFee.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Safety Fee</span><span>-$${safetyFee.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Zombie Insurance</span><span>-$${zombieInsurance.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Vehicle Depreciation</span><span>-$${vehicleDepr.toFixed(2)}</span></div>
            <div class="payslip-row"><span>App Maintenance Fee</span><span>-$${appMaintenance.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Surge Recalibration</span><span>-$${surgeRecal.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Community Support Fund</span><span>-$${communityFund.toFixed(2)}</span></div>
            <div class="payslip-row"><span>"Technology Fee"</span><span>-$${techFee.toFixed(2)}</span></div>
            <div class="payslip-row"><span>Convenience Charge</span><span>-$${convenienceCharge.toFixed(2)}</span></div>
          </div>

          <div class="payslip-section">
            <div class="payslip-row net">
              <span>NET PAY</span>
              <span class="net-amount">$${netPay.toFixed(2)}</span>
            </div>
          </div>

          <div class="payslip-footer">
            "Thank you for being a valued member of the DOOMDASH family.<br>
            Your hustle inspires us all."<br>
            <span class="payslip-ceo">&mdash; Sent from the DOOMDASH Cayman Islands office</span>
          </div>
        </div>

        <button id="restart-btn">ACCEPT &amp; START ANOTHER SHIFT</button>
        <div class="win-fine-print">By clicking above you waive your right to dispute this pay statement.</div>
      </div>
    `;
    this.container.appendChild(this.winEl);
    this.winEl.querySelector('#restart-btn')!.addEventListener('click', () => {
      this.onRestart();
    });
  }

  showOrderSelect(orders: Order[], onSelect: (index: number) => void): void {
    this.orderSelectEl = document.createElement('div');
    this.orderSelectEl.className = 'order-select';

    const header = document.createElement('div');
    header.className = 'order-select-header';
    header.innerHTML = orders.length === 1 && orders[0].risk === 'VIP'
      ? '<div class="os-title vip-flash">PRIORITY VIP ORDER</div><div class="os-sub">Accept immediately. No pressure. (There\'s pressure.)</div>'
      : '<div class="os-title">NEW ORDERS AVAILABLE</div><div class="os-sub">Choose wisely. Or don\'t. The algorithm doesn\'t care.</div>';
    this.orderSelectEl.appendChild(header);

    const cardRow = document.createElement('div');
    cardRow.className = 'order-card-row';

    orders.forEach((order, idx) => {
      const card = document.createElement('div');
      card.className = 'order-card';
      if (order.risk === 'VIP') card.classList.add('vip');

      const riskClass = order.risk.toLowerCase();
      const dist = Math.floor(Math.sqrt(
        (order.deliveryX - order.restaurantX) ** 2 +
        (order.deliveryZ - order.restaurantZ) ** 2
      ));

      card.innerHTML = `
        ${order.risk === 'VIP' ? '<div class="card-vip-banner">VIP</div>' : ''}
        <div class="card-restaurant">${order.restaurantName}</div>
        <div class="card-details">
          <div class="card-detail">
            <div class="card-detail-label">TIME LIMIT</div>
            <div class="card-detail-value">${order.timeLimit}s</div>
          </div>
          <div class="card-detail">
            <div class="card-detail-label">DISTANCE</div>
            <div class="card-detail-value">${dist}m</div>
          </div>
        </div>
        <div class="card-risk ${riskClass}">${order.risk} RISK</div>
        <div class="card-payout">$${order.payout}</div>
        <div class="card-accept">TAP TO ACCEPT</div>
      `;

      card.addEventListener('click', () => onSelect(idx));
      cardRow.appendChild(card);
    });

    this.orderSelectEl.appendChild(cardRow);
    this.container.appendChild(this.orderSelectEl);
  }

  hideOrderSelect(): void {
    this.orderSelectEl?.remove();
    this.orderSelectEl = null;
  }

  updateOrder(
    order: Order,
    timeLeft: number,
    phase: string,
    stars: number,
    earnings: number,
    distance?: number
  ): void {
    if (!this.appOverlay) return;

    const urgent = timeLeft < 15;
    const distStr = distance !== undefined ? `${Math.floor(distance)}m away` : '...';
    const phaseName = phase === 'PICK UP' ? 'PICKING UP' : 'DELIVERING';
    const phaseIcon = phase === 'PICK UP' ? '&#9654;' : '&#9733;';

    this.appOverlay.innerHTML = `
      <div class="app-header">
        <div class="app-logo">DOOMDASH</div>
        <div class="app-status ${urgent ? 'urgent' : ''}">
          ${urgent ? 'HURRY' : 'ACTIVE'}
        </div>
      </div>
      <div class="order-info">
        <div class="order-phase">${phaseIcon} ${phaseName}</div>
        <div class="order-restaurant">${order.restaurantName}</div>
        <div class="order-distance">${distStr}</div>
        <div class="order-timer ${urgent ? 'urgent' : ''}">${Math.ceil(Math.max(0, timeLeft))}s</div>
      </div>
      <div class="order-payout-bar">
        <span>$${order.payout}</span>
      </div>
      <div class="app-stats">
        <div class="stat">
          <div class="stat-label">RATING</div>
          <div class="stat-value stars-val">${'&#9733;'.repeat(Math.floor(stars))} ${stars.toFixed(1)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">SHIFT $</div>
          <div class="stat-value earnings-val">$${earnings}</div>
        </div>
      </div>
    `;
  }

  updateNoise(level: number): void {
    if (!this.noiseEl) return;
    const fill = this.noiseEl.querySelector('.noise-bar-fill') as HTMLElement;
    const label = this.noiseEl.querySelector('.noise-label') as HTMLElement;
    if (!fill) return;

    const pct = Math.floor(level * 100);
    fill.style.width = pct + '%';

    if (level > 0.7) {
      fill.className = 'noise-bar-fill high';
      if (label) label.textContent = 'LOUD';
    } else if (level > 0.4) {
      fill.className = 'noise-bar-fill medium';
      if (label) label.textContent = 'NOISE';
    } else {
      fill.className = 'noise-bar-fill';
      if (label) label.textContent = 'QUIET';
    }
  }

  updateDamage(damage: number): void {
    if (!this.damageEl) return;
    const fill = this.damageEl.querySelector('.damage-bar-fill') as HTMLElement;
    if (!fill) return;
    const pct = Math.floor(damage * 100);
    fill.style.width = pct + '%';
    if (damage > 0.7) {
      fill.className = 'damage-bar-fill critical';
    } else if (damage > 0.4) {
      fill.className = 'damage-bar-fill warning';
    } else {
      fill.className = 'damage-bar-fill';
    }
  }

  updateSpeed(speed: number): void {
    if (!this.speedEl) return;
    const mph = Math.floor(speed * 2.2);
    const numEl = this.speedEl.querySelector('.speed-num');
    if (numEl) numEl.textContent = String(mph);
  }

  addNotification(text: string, isWarning: boolean = false): void {
    const el = document.createElement('div');
    el.className = 'notification' + (isWarning ? ' warning' : '');
    el.innerHTML = `<span class="notif-icon">${isWarning ? '&#9888;' : '&#9679;'}</span> ${text}`;
    this.notificationsEl.appendChild(el);

    this.activeTimers.push(window.setTimeout(() => {
      el.classList.add('fading');
    }, 3200));

    this.activeTimers.push(window.setTimeout(() => {
      el.remove();
    }, 4000));
  }

  showPopup(text: string, color: string = '#00ff66', subtext?: string): void {
    const el = document.createElement('div');
    el.className = 'game-popup';
    el.style.color = color;
    el.style.textShadow = `0 0 20px ${color}, 0 0 40px ${color}`;
    el.innerHTML = text + (subtext ? `<div class="popup-sub">${subtext}</div>` : '');
    this.popupContainer.appendChild(el);

    this.activeTimers.push(window.setTimeout(() => {
      el.classList.add('fade-out');
    }, 1200));

    this.activeTimers.push(window.setTimeout(() => {
      el.remove();
    }, 2000));
  }

  private clearAll(): void {
    // Clear all pending timers to prevent stale DOM operations
    for (const id of this.activeTimers) clearTimeout(id);
    this.activeTimers = [];

    this.titleEl?.remove();
    this.titleEl = null;
    this.tutorialEl?.remove();
    this.tutorialEl = null;
    this.gameOverEl?.remove();
    this.gameOverEl = null;
    this.winEl?.remove();
    this.winEl = null;
    this.appOverlay?.remove();
    this.appOverlay = null;
    this.orderSelectEl?.remove();
    this.orderSelectEl = null;
    this.noiseEl?.remove();
    this.noiseEl = null;
    this.speedEl?.remove();
    this.speedEl = null;
    this.damageEl?.remove();
    this.damageEl = null;
  }

  showLevelSelect(levels: LevelInfo[], onSelect: (levelType: LevelType) => void): void {
    this.clearAll();

    const levelSelectEl = document.createElement('div');
    levelSelectEl.className = 'level-select-screen';

    levelSelectEl.innerHTML = `
      <div class="level-select-container">
        <h2>SELECT DELIVERY ZONE</h2>
        <div class="level-grid">
          ${levels.map(level => `
            <div class="level-card ${level.progress}" data-type="${level.type}">
              <div class="level-thumbnail" style="background: ${level.thumbnail}"></div>
              <div class="level-info">
                <h3>${level.name}</h3>
                <p>${level.description}</p>
                <div class="level-stats">
                  ${level.progress === 'locked' 
                    ? `<span class="locked-text">🔒 Unlock at $${level.unlockRequirement} total earnings</span>`
                    : `
                      ${level.bestEarnings > 0 ? `<span>Best: $${level.bestEarnings}</span>` : ''}
                      ${level.deliveriesCompleted > 0 ? `<span>${level.deliveriesCompleted} deliveries</span>` : ''}
                    `
                  }
                </div>
              </div>
              ${level.progress === 'completed' ? '<div class="level-badge">✓</div>' : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    this.container.appendChild(levelSelectEl);

    // Add click handlers
    levelSelectEl.querySelectorAll('.level-card').forEach(card => {
      const type = card.getAttribute('data-type') as LevelType;
      const level = levels.find(l => l.type === type);

      if (level && level.progress !== 'locked') {
        card.addEventListener('click', () => {
          onSelect(type);
        });
        card.classList.add('clickable');
      }
    });
  }
}

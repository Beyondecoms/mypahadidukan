/* Seabuckthorn landing page. Self-contained: works whether or not the theme
   loads product-card-variants.js. Adds to cart with the Ajax API, then refreshes
   and opens the theme's cart drawer (#nc-cart-drawer / window.ncCartOpen). */
(() => {
  const sticky = document.querySelector('[data-sbt-sticky]');
  const optionOf = (card) => {
    const select = card && card.querySelector('[data-sbt-select]');
    return select ? select.selectedOptions[0] : null;
  };

  const syncCard = (card) => {
    const option = optionOf(card);
    if (!option) return;
    const available = option.dataset.available === 'true';
    const map = {
      after: option.dataset.sbtAfter,
      cost: option.dataset.sbtCost,
      detail: option.dataset.sbtDetail,
      price: option.dataset.price,
      compare: option.dataset.comparePrice,
      title: option.dataset.sbtTitle
    };
    card.querySelectorAll('[data-sbt-field]').forEach((el) => {
      const value = map[el.dataset.sbtField];
      if (value !== undefined) el.textContent = value;
    });
    const price = card.querySelector('[data-sbt-price]');
    if (price) price.textContent = option.dataset.price;
    const compare = card.querySelector('[data-sbt-compare]');
    if (compare) { compare.textContent = option.dataset.comparePrice; compare.hidden = !option.dataset.comparePrice; }
    const discount = card.querySelector('[data-sbt-discount]');
    if (discount) { discount.textContent = option.dataset.discount; discount.hidden = !option.dataset.discount; }
    const add = card.querySelector('[data-sbt-add]');
    if (add && !add.dataset.busy) {
      add.dataset.variantId = option.value;
      add.disabled = !available;
      const label = add.querySelector('[data-sbt-add-label]');
      if (label) label.textContent = available ? 'Add To Cart' : 'Out of Stock';
    }
    card.querySelectorAll('[data-sbt-pack]').forEach((tile) => {
      tile.setAttribute('aria-checked', String(tile.dataset.value === option.value));
    });
    if (card.hasAttribute('data-sbt-hero')) syncSticky(card, map);
  };

  /* Same drawer refresh the theme's card script does. */
  const renderDrawer = (markup) => {
    const html = new DOMParser().parseFromString(markup, 'text/html');
    ['#nc-body', '.nc-price-breakdown', '.cart-drawer__footer'].forEach((selector) => {
      const replacement = html.querySelector(selector);
      if (!replacement) return;
      const current = document.querySelector(selector);
      if (current) current.replaceWith(replacement);
      else if (selector === '.nc-price-breakdown') document.querySelector('.cart-drawer__footer')?.before(replacement);
    });
  };

  const openDrawer = () => {
    if (typeof window.ncCartOpen === 'function') window.ncCartOpen();
    else document.dispatchEvent(new CustomEvent('cart:open'));
  };

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-sbt-add]');
    if (!button || button.disabled) return;
    const card = button.closest('[data-sbt-card]');
    const select = card.querySelector('[data-sbt-select]');
    const label = button.querySelector('[data-sbt-add-label]');
    const root = (window.Shopify && window.Shopify.routes && window.Shopify.routes.root) || '/';
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    let added = false;
    button.dataset.busy = '1';
    button.disabled = true;
    if (select) select.disabled = true;
    if (label) label.textContent = 'Adding...';
    try {
      const response = await fetch(`${root}cart/add.js`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: button.dataset.variantId, quantity: 1, sections: ['cart-drawer'], sections_url: window.location.pathname })
      });
      if (!response.ok) throw new Error(await response.text());
      added = true;
      const result = await response.json();
      if (result.sections && result.sections['cart-drawer']) renderDrawer(result.sections['cart-drawer']);
      openDrawer();
      const cart = await fetch(`${root}cart.js`, { headers, cache: 'no-store' }).then((r) => r.json());
      if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') publish(PUB_SUB_EVENTS.cartUpdate, { source: 'sbt-landing', cartData: cart });
      if (typeof window.ncUpdatePriceBreakdown === 'function') window.ncUpdatePriceBreakdown(cart);
      setCount(cart.item_count);
    } catch (error) {
      console.error(error);
    } finally {
      if (label) label.textContent = added ? 'Added ✓' : 'Try again';
      setTimeout(() => {
        delete button.dataset.busy;
        if (select) select.disabled = false;
        syncCard(card);
      }, 1000);
    }
  });

  /* Pack tiles drive the (visually hidden) select so the theme script stays in charge. */
  document.addEventListener('click', (event) => {
    const tile = event.target.closest('[data-sbt-pack]');
    if (!tile) return;
    const card = tile.closest('[data-sbt-card]');
    const select = card.querySelector('[data-sbt-select]');
    if (select.disabled) return;
    select.value = tile.dataset.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });

  document.addEventListener('change', (event) => {
    const select = event.target.closest('[data-sbt-select]');
    const card = select && select.closest('[data-sbt-card]');
    if (card) syncCard(card);
  });

  /* Keyboard support for the pack tiles (radio group). */
  document.addEventListener('keydown', (event) => {
    const tile = event.target.closest('[data-sbt-pack]');
    if (!tile || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const tiles = [...tile.parentElement.querySelectorAll('[data-sbt-pack]')];
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1;
    const next = tiles[(tiles.indexOf(tile) + step + tiles.length) % tiles.length];
    next.focus();
    next.click();
  });

  /* Copy the discount code. */
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-sbt-copy]');
    if (!button) return;
    try { await navigator.clipboard.writeText(button.dataset.sbtCopy); } catch (e) { /* clipboard blocked */ }
    const label = button.textContent;
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = label; }, 1800);
  });

  /* Click-to-play video facade: nothing loads until the visitor asks. */
  document.addEventListener('click', (event) => {
    const play = event.target.closest('[data-sbt-play]');
    if (!play) return;
    const box = play.closest('[data-sbt-video]');
    const youtube = box.dataset.youtube;
    const file = box.querySelector('template');
    if (youtube) {
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&mute=1&loop=1&playlist=${youtube}&rel=0&playsinline=1`;
      iframe.title = box.dataset.title || 'Video';
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.allowFullscreen = true;
      box.replaceChildren(iframe);
    } else if (file) {
      box.replaceChildren(file.content.cloneNode(true));
      const video = box.querySelector('video');
      if (video) {
        video.loop = true;
        video.muted = true;
        video.defaultMuted = true;
        video.play().catch(() => {});
      }
    }
  });

  /* Proxy buttons (final CTA, mobile sticky bar) press the hero's add button. */
  document.addEventListener('click', (event) => {
    const proxy = event.target.closest('[data-sbt-add-hero]');
    if (!proxy) return;
    const hero = document.querySelector('[data-sbt-hero]');
    const add = hero && hero.querySelector('[data-sbt-add]');
    if (add && !add.disabled) {
      add.click();
    } else if (proxy.dataset.href) {
      window.location.href = proxy.dataset.href;
    }
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-sbt-open-cart]')) return;
    openDrawer();
  });

  /* Mobile sticky bar: shown once the hero buy box scrolls out of view. */
  function syncSticky(card, map) {
    if (!sticky) return;
    sticky.querySelectorAll('[data-sbt-field]').forEach((el) => {
      const value = map[el.dataset.sbtField];
      if (value !== undefined) el.textContent = value;
    });
  }
  function setCount(count) {
    if (!sticky) return;
    const cart = sticky.querySelector('[data-sbt-open-cart]');
    if (!cart) return;
    cart.hidden = !count;
    const n = cart.querySelector('[data-sbt-count]');
    if (n) n.textContent = count;
  }
  if (sticky) {
    const target = document.querySelector('[data-sbt-hero]');
    if (target && 'IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        sticky.classList.toggle('is-visible', !entry.isIntersecting && entry.boundingClientRect.top < 0);
      }).observe(target);
    }
    if (typeof subscribe === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
      subscribe(PUB_SUB_EVENTS.cartUpdate, (e) => { if (e && e.cartData) setCount(e.cartData.item_count); });
    }
  }

  document.querySelectorAll('[data-sbt-card]').forEach(syncCard);
})();

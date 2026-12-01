(() => {
  function updateCard(card, select) {
    const option = select.selectedOptions[0];
    if (!option) return;

    const button = card.querySelector('[data-card-add]');
    const available = option.dataset.available === 'true';
    button.dataset.variantId = option.value;
    button.disabled = !available;
    button.querySelector('[data-card-add-label]').textContent = available ? 'Add To Cart' : 'Out of Stock';
    if (button.dataset.cardSoldoutClass) {
      button.classList.toggle(button.dataset.cardSoldoutClass, !available);
    }
    if (button.dataset.cardProductTitle) {
      if (available) button.setAttribute('aria-label', `Add ${button.dataset.cardProductTitle} to cart`);
      else button.removeAttribute('aria-label');
    }

    for (const [selector, value] of [
      ['[data-card-price]', option.dataset.price],
      ['[data-card-compare]', option.dataset.comparePrice],
      ['[data-card-discount]', option.dataset.discount]
    ]) {
      const field = card.querySelector(selector);
      const amount = field.querySelector('.money') || field;
      amount.textContent = value;
      field.hidden = !value;
    }

    const wishlist = card.querySelector('[data-swaction="addToWishlist"]');
    if (wishlist) wishlist.dataset.variantId = option.value;
  }

  document.addEventListener('change', (event) => {
    const select = event.target.closest('[data-card-pack]');
    if (select) updateCard(select.closest('[data-variant-card]'), select);
  });

  function renderDrawer(markup) {
    const html = new DOMParser().parseFromString(markup, 'text/html');
    for (const selector of ['#nc-body', '.nc-price-breakdown', '.cart-drawer__footer']) {
      const replacement = html.querySelector(selector);
      if (!replacement) continue;
      const current = document.querySelector(selector);
      if (current) current.replaceWith(replacement);
      else if (selector === '.nc-price-breakdown') {
        document.querySelector('.cart-drawer__footer')?.before(replacement);
      }
    }
  }

  document.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-card-add]');
    if (!button || button.disabled) return;

    const card = button.closest('[data-variant-card]');
    const select = card.querySelector('[data-card-pack]');
    const label = button.querySelector('[data-card-add-label]');
    const selectWasDisabled = select.disabled;
    const root = window.Shopify?.routes?.root || '/';
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    let added = false;
    button.disabled = true;
    select.disabled = true;
    label.textContent = 'Adding...';

    try {
      const response = await fetch(`${root}cart/add.js`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: button.dataset.variantId,
          quantity: 1,
          sections: ['cart-drawer'],
          sections_url: window.location.pathname
        })
      });
      if (!response.ok) throw new Error(await response.text());
      added = true;
      const result = await response.json();
      if (result.sections?.['cart-drawer']) renderDrawer(result.sections['cart-drawer']);
      if (typeof window.ncCartOpen === 'function') window.ncCartOpen();

      const cartResponse = await fetch(`${root}cart.js`, { headers, cache: 'no-store' });
      if (!cartResponse.ok) throw new Error('Could not refresh the cart.');
      const cart = await cartResponse.json();
      if (typeof publish !== 'undefined' && typeof PUB_SUB_EVENTS !== 'undefined') {
        publish(PUB_SUB_EVENTS.cartUpdate, { source: card.dataset.cardSource || 'cart-items', cartData: cart });
      }
      if (typeof window.ncUpdatePriceBreakdown === 'function') window.ncUpdatePriceBreakdown(cart);
    } catch (error) {
      console.error(error);
    } finally {
      label.textContent = added ? 'Added ✓' : 'Try again';
      window.setTimeout(() => {
        select.disabled = selectWasDisabled;
        updateCard(card, select);
      }, 1000);
    }
  });
})();

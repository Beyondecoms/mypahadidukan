// Store locator search + city filter (sections/store-locator.liquid).
// Cards carry data-city and data-search (both lowercased in Liquid).
if (!customElements.get('store-locator')) {
  class StoreLocator extends HTMLElement {
    connectedCallback() {
      if (this.initialised) return;
      this.initialised = true;

      this.input = this.querySelector('[data-sl-search]');
      this.chips = Array.from(this.querySelectorAll('[data-sl-city]'));
      this.cards = Array.from(this.querySelectorAll('[data-sl-store]'));
      this.grid = this.querySelector('[data-sl-grid]');
      this.count = this.querySelector('[data-sl-count]');
      this.invite = this.querySelector('[data-sl-invite]');
      this.empty = this.querySelector('[data-sl-empty]');
      this.city = '';

      if (this.input) this.input.addEventListener('input', () => this.update());
      this.chips.forEach((chip) => {
        chip.addEventListener('click', () => {
          this.city = chip.dataset.slCity || '';
          this.update();
        });
      });
      const reset = this.querySelector('[data-sl-reset]');
      if (reset) reset.addEventListener('click', () => this.reset());
    }

    update() {
      const query = (this.input ? this.input.value : '').trim().toLowerCase().replace(/\s+/g, ' ');
      let visible = 0;

      this.cards.forEach((card) => {
        const cityMatch = !this.city || card.dataset.city === this.city;
        const textMatch = !query || (card.dataset.search || '').includes(query);
        const show = cityMatch && textMatch;
        card.hidden = !show;
        if (show) visible += 1;
      });

      this.chips.forEach((chip) => {
        chip.setAttribute('aria-pressed', String((chip.dataset.slCity || '') === this.city));
      });

      if (this.count) this.count.textContent = `${visible} ${visible === 1 ? 'store' : 'stores'}`;
      if (this.invite) this.invite.hidden = visible === 0;
      if (this.grid) this.grid.hidden = visible === 0;
      if (this.empty) this.empty.hidden = visible > 0;
    }

    reset() {
      this.city = '';
      if (this.input) this.input.value = '';
      this.update();
      if (this.input) this.input.focus();
    }
  }

  customElements.define('store-locator', StoreLocator);
}

/*
  Pincode delivery check under Buy It Now on the product page.
  Markup: snippets/delivery-pincode-check.liquid

  Page speed: nothing is fetched on page load. The list of pincodes we deliver
  to (assets/delivery-pincodes.json, about 9 KB gzipped) is fetched the first
  time a shopper focuses the pincode box; after that the browser caches it.

  List format: "ranges" is a comma-separated list of runs of consecutive
  pincodes. Each run is "<gap>" or "<gap>-<extra>", both in base 36. <gap> is
  the distance from the last pincode of the previous run (from 0 for the first
  run) to this run's first pincode; <extra> is how many more consecutive
  pincodes the run covers. So "255t-3,2" means 100001 to 100004, then 100006.
  Rebuild the file with scripts/build-delivery-pincodes.js.
*/
(function () {
  var DELIVERY_TIME = '7–9 days';
  var pincodesPromise = null;

  function loadPincodes(url) {
    if (!pincodesPromise) {
      pincodesPromise = fetch(url)
        .then(function (response) {
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.json();
        })
        .then(function (data) {
          return decodeRanges(data.ranges);
        })
        .catch(function (error) {
          pincodesPromise = null; // let the next check try again
          throw error;
        });
    }
    return pincodesPromise;
  }

  function decodeRanges(ranges) {
    var pincodes = new Set();
    var previousEnd = 0;
    ranges.split(',').forEach(function (run) {
      var parts = run.split('-');
      var start = previousEnd + parseInt(parts[0], 36);
      var end = start + (parts[1] ? parseInt(parts[1], 36) : 0);
      for (var pincode = start; pincode <= end; pincode++) pincodes.add(pincode);
      previousEnd = end;
    });
    return pincodes;
  }

  function setUp(root) {
    var form = root.querySelector('form');
    var input = root.querySelector('input');
    var result = root.querySelector('[data-pincode-result]');
    var url = root.getAttribute('data-pincodes-url');
    var latestCheck = 0;

    function show(state, message) {
      result.textContent = message;
      result.setAttribute('data-state', state);
      result.hidden = false;
    }

    // Start loading the list as soon as the shopper reaches for the box.
    input.addEventListener(
      'focus',
      function () {
        loadPincodes(url).catch(function () {});
      },
      { once: true }
    );

    // Digits only. An answer for the old pincode disappears as soon as it changes.
    input.addEventListener('input', function () {
      var digits = input.value.replace(/\D/g, '').slice(0, 6);
      if (digits !== input.value) input.value = digits;
      result.hidden = true;
      latestCheck++;
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var pincode = input.value;
      var check = ++latestCheck;

      if (!/^[1-9][0-9]{5}$/.test(pincode)) {
        show('error', 'Please enter a valid 6-digit pincode');
        return;
      }

      show('loading', 'Checking…');
      loadPincodes(url).then(
        function (pincodes) {
          if (check !== latestCheck) return;
          if (pincodes.has(Number(pincode))) {
            show('ok', 'Delivers to ' + pincode + ' in ' + DELIVERY_TIME);
          } else {
            show('error', "Sorry, we don't deliver to " + pincode + ' yet');
          }
        },
        function () {
          if (check !== latestCheck) return;
          show('error', "Couldn't check right now. Please try again.");
        }
      );
    });
  }

  document.querySelectorAll('[data-pincode-check]').forEach(setUp);
})();

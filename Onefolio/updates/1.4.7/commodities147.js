// Separate subscriptions keep the indices and the two futures independent.
const commodities147 = [
  {symbol:"GC", name:"금 선물", kind:"commodity", exchange:"COMEX", currency:"USD"},
  {symbol:"CL", name:"WTI 원유 선물", kind:"commodity", exchange:"NYMEX", currency:"USD"}
];

function watchCommodities147(update) {
  let generation = 0;
  function refresh() {
    if (document.hidden) return;
    const current = ++generation;
    for (const item of commodities147) {
      const accept = quote => {
        if (generation === current) update(rows => ({...rows, [item.symbol]:quote}));
      };
      Eu(item).then(accept, () => accept(null));
    }
  }
  refresh();
  const timer = window.setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    generation++;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", refresh);
  };
}

// STUB — replaced by the boxes subagent.
export function openBox({ category }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div style="position:fixed;inset:0;background:#0008;display:grid;place-items:center;z-index:100"><div style="background:#432;padding:30px;border-radius:12px">
      <div data-testid="box" style="font-size:80px;cursor:pointer">📦</div><p>${category}</p><button>Unpack</button></div></div>`;
    root.querySelector('button').onclick = () => { root.innerHTML = ''; resolve(); };
  });
}

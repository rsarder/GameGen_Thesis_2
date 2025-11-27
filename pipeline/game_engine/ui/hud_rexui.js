
// game_engine/ui/hud_rexui.js
// Optional HUD backend using rexUI. Safe fallback to plain text.
export function mountRexUIHUD(scene, opts){
  const cfg = Object.assign({ showCoins:true, showDeaths:true, showLevel:true }, opts||{});
  const rexUI = scene.rexUI;
  const pad = 8;
  const items = [];
  const makeText = (str, y) => {
    if (!rexUI) {
      const t = scene.add.text(pad, y, str, { fontSize: 14, color: '#fff' }).setScrollFactor(0);
      items.push(t); return t;
    }
    const label = rexUI.add.label({
      x: pad, y,
      text: scene.add.text(0,0,str,{ fontSize: 14, color:'#fff' }),
      space: { left:6, right:6, top:4, bottom:4 },
      align: 'left'
    }).layout();
    label.setScrollFactor?.(0);
    label.setOrigin?.(0,0);
    items.push(label);
    return label;
  };

  let top = pad;
  const title = cfg.showLevel ? makeText(scene.__level?.meta?.name || '', top) : null; if (title) top += 18;
  const coins = cfg.showCoins ? makeText('Coins: 0', top) : null; if (coins) top += 18;
  const deaths = cfg.showDeaths ? makeText('Deaths: 0', top) : null; if (deaths) top += 18;

  function setText(node, str){
    if (!node) return;
    if (node.text) node.text = str;
    // rexUI label: get text element is first child text; simplest is try set a 'text' property on children:
    if (node.getElement) {
      const t = node.getElement('text');
      if (t && t.setText) t.setText(str);
    } else if (node.setText) node.setText(str);
  }

  function refresh(){
    try {
      const p = scene.__progress || { coins:0, deaths:0 };
      if (title) setText(title, scene.__level?.meta?.name || '');
      if (coins) setText(coins, 'Coins: ' + (p.coins|0));
      if (deaths) setText(deaths, 'Deaths: ' + ((p.deaths||0)|0));
    } catch(e){ /* no-op */ }
  }

  scene.events?.on?.('update', refresh);
  refresh();

  return {
    destroy(){
      scene.events?.off?.('update', refresh);
      items.forEach(i => i.destroy?.());
    }
  };
}

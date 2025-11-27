/**
 * Simple UI overlays: Start, Pause, Win.
 * Can be extended/replaced with rexUI later.
 */
export class UIScene extends Phaser.Scene {
  constructor() { super('UI'); }
  create() {
    const cam = this.cameras.main;
    this._text = this.add.text(cam.centerX, 30, '', { fontSize: '16px', color: '#ffffff' }).setOrigin(0.5,0);
    this.events.on('show-start', (name) => { this._text.setText(`▶ ${name}`); this._text.setAlpha(1); });
    this.events.on('show-pause', () => { this._text.setText('⏸ Pause (P to resume)'); this._text.setAlpha(1); });
    this.events.on('show-win', (name) => { this._text.setText(`🏁 ${name} — You Win!`); this._text.setAlpha(1); });
    this.events.on('clear', () => { this._text.setAlpha(0); });
  }
}

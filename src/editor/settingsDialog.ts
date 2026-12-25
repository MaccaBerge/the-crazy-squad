// The one Settings window: how the editor works for the person at this computer, not anything in a level. Each page draws itself;
// this only holds them together.

export type PageId = 'keys' | 'people' | 'mac' | 'news';
export interface Page {
  id: PageId; name: string; icon: string; /** Where it draws. */ box: HTMLElement;
  /** Whether there is anything on it now. Always, if it doesn't say. */ on?: () => boolean;
  /** It comes in sight. */ show: () => void;
}
const CROSS = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';

export class SettingsDialog {
  private at: PageId = 'keys';
  constructor(private readonly root: HTMLDialogElement, private readonly pages: readonly Page[], closed: () => void) {
    root.innerHTML = `<header><h2 id="prefstitle">Settings</h2><button class="tiny" data-page="" aria-label="Close" title="Close">${CROSS}</button></header><nav aria-label="Settings"></nav>`;
    for (const { box } of pages) (box.className = 'page'), root.append(box);
    root.addEventListener('click', (e) => {
      if (e.target === root) return root.close(); // beside it
      const b = (e.target as Element).closest<HTMLElement>('[data-page]');
      if (b) b.dataset.page ? this.show(b.dataset.page as PageId) : root.close();
    });
    root.addEventListener('close', closed);
  }
  get open() { return this.root.open; }
  showing(id: PageId) { return this.root.open && this.at === id; }
  show(id: PageId = this.at) {
    const on = this.pages.filter((p) => p.on?.() ?? true), page = on.find((p) => p.id === id) ?? on[0];
    this.at = page.id;
    const nav = this.root.querySelector('nav')!, held = nav.contains(document.activeElement);
    nav.innerHTML = on.map((p) => `<button class="lv" data-page="${p.id}" aria-current="${p === page}">${p.icon}<span>${p.name}</span></button>`).join('');
    for (const p of this.pages) p.box.hidden = p !== page;
    const fresh = !this.root.open;
    if (fresh) this.root.showModal();
    if (held || fresh) nav.querySelector<HTMLElement>('[aria-current=true]')!.focus();
    page.show();
  }
}

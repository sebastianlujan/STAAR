"use client";

import { useEffect, useState } from 'react';
import { CreateBasketContainer, type SavedDraft } from './CreateBasketContainer';
import { TextLink, ws } from '../../ui/organisms/shared/Workspace/Workspace';
import styles from './CreateWorkspaceContainer.module.css';

const KEY = 'starr:basket-drafts:v1';
export function CreateWorkspaceContainer() {
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(saved)) setDrafts(saved.filter((draft): draft is SavedDraft => typeof draft?.id === 'string' && typeof draft?.name === 'string' && typeof draft?.symbol === 'string' && Array.isArray(draft?.picked) && Array.isArray(draft?.legSymbols)));
    } catch { /* Session drafts still work when storage is unavailable. */ }
  }, []);
  const save = (draft: SavedDraft) => {
    setDrafts((current) => {
      const next = current.some((item) => item.id === draft.id) ? current.map((item) => item.id === draft.id ? draft : item) : [...current, draft];
      try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Keep the current page draft. */ }
      return next;
    });
  };
  return <>
    <div className={`${ws.sectionTitle} ${ws.taskHead} ${styles.head}`}><div><h2>Create a basket</h2><p>Choose fixed underlying assets. Creation does not fund the market.</p></div><CreateBasketContainer compact onSaved={save} /></div>
    <div className={ws.twoColumn}>
      <section>
        <ol className={ws.steps}>
          <li><div><strong>Define the exposure</strong><p>Open New basket draft. Name it, search assets, and set the units each share will hold.</p></div></li>
          <li><div><strong>Review the composition</strong><p>Check the selected assets, fixed units and reference value. Go Back if you want to edit.</p></div></li>
          <li><div><strong>Save the draft</strong><p>Save it to the list below for this session. A draft is not a live market.</p></div></li>
        </ol>
        <section className={styles.drafts} aria-label="Your drafts">
          <div className={ws.sectionTitle}><h2>Your drafts</h2><span className={ws.aside}>This session only</span></div>
          {drafts.length === 0 ? <p>No drafts yet. Start with a name and one or more registered assets.</p> : drafts.map((draft) => <article key={draft.id} className={styles.row}>
            <div><strong>{draft.symbol} · {draft.name}</strong><p>{draft.picked.map((leg, index) => `${leg.units} ${draft.legSymbols[index] ?? 'asset'}`).join(' · ')}</p></div><span className={ws.pill}>Draft only</span>
            <div className={styles.actions}><CreateBasketContainer compact label="Edit draft" initial={draft} onSaved={save} /><CreateBasketContainer compact label="Launch on fork" initial={draft} launch /></div>
          </article>)}
        </section>
      </section>
      <aside className={ws.contextPanel}>
        <img className={ws.contextArt} src="/art/curator-observatory.png" alt="" />
        <h3>What comes after a draft?</h3><p>A real launch creates and initializes the basket. It then needs minted shares and initial liquidity before trading. Saving a draft alone does none of these.</p>
        <h3>Fee auctions are a separate job</h3><p>A fee-rights bidder rents a temporary right to swap fees. Winning a seat never changes the basket composition.</p>
        <TextLink href="/app/curate?view=auctions">Explore fee auctions</TextLink>
      </aside>
    </div>
  </>;
}

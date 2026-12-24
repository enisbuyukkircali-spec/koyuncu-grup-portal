'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Printer} from 'lucide-react';
import type {OperationDoc} from '@/lib/operation-procedure';
import styles from './OperationDetail.module.css';

// Client memory only. A page reload clears the local checks for every notice.
const selections = new Map<string, Set<number>>();

export function OperationChecks({docId, check}: {docId: string; check: OperationDoc['check']}) {
  const [marked, setMarked] = useState(() => new Set<number>());
  const heading = useId();
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setMarked(selections.get(docId) ?? new Set<number>());
  }, [docId]);

  function update(indices: Set<number>) {
    if (indices.size) selections.set(docId, indices);
    else selections.delete(docId);
    setMarked(indices);
  }
  function toggle(i: number, value: boolean) {
    const next = new Set(marked);
    if (value) next.add(i);
    else next.delete(i);
    update(next);
  }
  return <section className={styles.checks} aria-labelledby={heading}>
    <h2 id={heading}>{check.heading}</h2>
    <div className={styles.marks} role="group" aria-labelledby={heading}>
      {check.items.map((question, index) => <label key={index}>
        <input type="checkbox" autoComplete="off" ref={index === 0 ? first : undefined}
          checked={marked.has(index)} onChange={e => toggle(index, e.target.checked)}/>
        <span>{question}</span>
      </label>)}
    </div>
    {check.note && <p>{check.note}</p>}
    {marked.size > 0 && <div className={styles.checkedState}>
      <span role="status">{marked.size} / {check.items.length} işaretli · İşaretler kaydedilmez</span>
      <button type="button" onClick={() => { update(new Set()); first.current?.focus(); }}>İşaretleri kaldır</button>
    </div>}
  </section>;
}

export function PrintButton() {
  return <button className={styles.print} type="button" onClick={() => window.print()}>
    <Printer size={17} aria-hidden/>Yazdır
  </button>;
}

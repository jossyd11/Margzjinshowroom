"use client";
import { useState } from "react";
import { NIGERIA_STATES, LGAS, type NigeriaState } from "@margzjin/shared";

/** State -> LGA dependent selects (all 774 LGAs). */
export function StateLga({ state: s0 = "", lga: l0 = "", onState }: { state?: string; lga?: string; onState?: (s: string) => void }) {
  const [state, setState] = useState(s0);
  const lgas = state ? LGAS[state as NigeriaState] : undefined;
  return (
    <div className="grid grid-cols-2 gap-3">
      <div><label className="label" htmlFor="state">State</label>
        <select id="state" name="state" value={state} required className="input" onChange={(e) => { setState(e.target.value); onState?.(e.target.value); }}><option value="">Select state</option>{NIGERIA_STATES.map((x) => <option key={x}>{x}</option>)}</select></div>
      <div><label className="label" htmlFor="lga">Local government area</label>
        <select id="lga" name="lga" key={state} defaultValue={l0} required className="input" disabled={!state}><option value="">{state ? "Select LGA" : "Choose a state first"}</option>{lgas?.map((x) => <option key={x}>{x}</option>)}</select></div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import './FleetManagement.css';
import api from '../adminApi';

const fields = [
  ['plate', 'Plate number', 20],
  ['model', 'Bus model', 100],
  ['tracker', 'Paired GPS ID', 64],
];

const createFields = [['id', 'Bus ID', 32], ...fields];

function BusDialog({ creating = false, bus, deleting, restoring, purge, onCancel, onSaved, onLogout }) {
  const dialog = useRef(null);
  const [closing, setClosing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function save(event) {
    event.preventDefault();
    if (saving || closing || expired) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setErrors({});
    try {
      const path = '/fleet/' + encodeURIComponent(bus.id);
      const trashPath = '/fleet/trash/' + encodeURIComponent(bus.id);
      if (restoring) {
        const { data } = await api.post(trashPath + '/restore');
        if (data.id !== bus.id) throw new Error('Unexpected restore response');
        setClosing(() => () => onSaved(data));
        return;
      }
      if (deleting) {
        const response = await api.delete(purge ? trashPath : path);
        if (response.status !== 204) throw new Error('Unexpected fleet response');
        setClosing(() => () => onSaved(null));
        return;
      }
      const { data } = creating ? await api.post('/fleet', values) : await api.patch(path, values);
      if (!data.id || (!creating && data.id !== bus.id)) throw new Error('Unexpected fleet response');
      setClosing(() => () => onSaved(data));
    } catch (error) {
      const response = error.response;
      if ([401, 419].includes(response?.status)) setExpired(true);
      else if (response?.status === 422) setErrors(response.data.errors);
      else setErrors({ form: response?.status === 409 ? response.data.message : deleting ? 'Could not delete this bus. Refresh the fleet and try again.' : 'Could not save this bus. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    if (!saving && !closing) setClosing(() => onCancel);
  }

  const input = 'mt-1.5 block w-full rounded-lg border border-[#cbd4d7] px-3 py-2.5 text-sm font-normal focus:outline-[#305667] aria-invalid:border-red-600';

  return (
    <dialog ref={dialog} aria-labelledby="bus-title" onCancel={event => { event.preventDefault(); cancel(); }}
      data-closing={!!closing} onAnimationEnd={event => {
        if (event.animationName === 'fleet-exit') closing?.();
      }}
      className="fleet-dialog m-auto w-[min(27rem,92vw)] rounded-2xl bg-white text-[#203440] shadow-xl backdrop:bg-slate-950/40">
      <form onSubmit={save} className="p-6">
        <h2 id="bus-title" className="text-xl font-bold mb-5">{creating ? 'Add Vehicle & Pair Hardware' : restoring ? 'Restore ' + bus.id + '?' : purge ? 'Delete ' + bus.id + ' forever?' : deleting ? 'Move ' + bus.id + ' to Trash?' : 'Edit ' + bus.id}</h2>
        {deleting || restoring ? (
          <p className="text-sm leading-6 text-[#586b75]">
            <strong>{bus.model} ({bus.plate})</strong><br />
            {restoring ? 'Return this bus to the fleet with its saved status and GPS pairing?' :
              purge ? 'This permanently deletes the bus and its GPS pairing. This cannot be undone.' :
              'You can restore this bus from Trash. Its ID, plate and GPS tracker will stay reserved.'}
          </p>
        ) : (
        <fieldset disabled={saving || expired} className="space-y-4">
          {(creating ? createFields : fields).map(([name, label, max]) => (
            <label key={name} className="block text-sm font-semibold">
              {label}
              <input className={input} required name={name} defaultValue={bus[name]} maxLength={max}
                aria-invalid={!!errors[name]} aria-describedby={errors[name] ? name + '-error' : undefined} />
              {errors[name] && <span role="alert" id={name + '-error'} className="text-xs text-red-700">{errors[name][0]}</span>}
            </label>
          ))}
          <label className="block text-sm font-semibold">
            Status
            <select name="status" className={input} defaultValue={bus.status}>
              <option>In Service</option>
              <option>Maintenance</option>
              <option>Out of Service</option>
            </select>
          </label>
        </fieldset>
        )}
        {(errors.form || errors.status || expired) && (
          <p role="alert" className="text-red-700 text-sm mt-3">{expired ? 'Your session expired. Sign in again to edit the fleet.' : errors.form || errors.status[0]}</p>
        )}
        <div className="mt-6 flex justify-end gap-3 text-sm font-semibold">
          <button type="button" disabled={saving} onClick={cancel} className="cursor-pointer rounded-lg border border-[#d8d8d3] px-4 py-2 hover:bg-slate-50">Cancel</button>
          {expired ? <button type="button" onClick={onLogout}>Sign in again</button> :
            deleting ? <button disabled={saving || !!closing} className="cursor-pointer rounded-lg bg-red-700 px-4 py-2 text-white hover:bg-red-800 disabled:opacity-60">{saving ? 'Working...' : purge ? 'Delete permanently' : 'Move to Trash'}</button> :
            <button disabled={saving || !!closing} className="cursor-pointer rounded-lg bg-[#305667] px-4 py-2 text-white hover:bg-[#203440] disabled:opacity-60">{saving ? 'Saving...' : restoring ? 'Restore bus' : creating ? 'Add & Pair' : 'Save changes'}</button>}
        </div>
      </form>
    </dialog>
  );
}

export default function FleetManagement({ buses, setBuses, notice, onLogout }) {
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState('');

  const [inTrash, setInTrash] = useState(false);
  function saved(updated) {
    if (action.creating) {
      setBuses(rows => [...rows, updated].sort((a, b) => a.id.localeCompare(b.id)));
      setMessage(updated.id + ' added and paired with ' + updated.tracker + '.');
      setAction(null);
      return;
    }
    if (!updated) {
      const id = action.bus.id;
      setBuses(rows => rows.filter(bus => bus.id !== id));
      setMessage(id + ' moved to Trash.');
      setAction(null);
      return;
    }
    setBuses(rows => rows.map(bus => bus.id === updated.id ? updated : bus));
    setAction(null);
    setMessage(updated.id + ' updated successfully.');
  }

  return (
    <section className="space-y-5 text-[#203440]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">2. Fleet Management</h2>
        <button type="button" aria-label="Trash" title="Trash" aria-haspopup="dialog" onClick={() => { setMessage(''); setInTrash(true); }}
          className="ml-auto inline-flex items-center justify-center rounded-lg border border-[#b9cbd2] px-3 py-2.5 text-sm font-semibold cursor-pointer hover:bg-slate-50">
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
        </button>
        <button type="button" onClick={() => { setMessage(''); setAction({ creating: true, bus: { status: 'Out of Service' } }); }}
          className="cursor-pointer rounded-lg bg-[#305667] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203440]">
          <span aria-hidden="true">+ </span>Add Vehicle &amp; Pair Hardware
        </button>
      </div>
      {notice}
      {message && <p role="status" className="rounded-lg bg-[#e5efec] text-[#225c51] p-3 text-sm">{message}</p>}
      <FleetTable rows={buses} setAction={setAction} setMessage={setMessage} />
      {inTrash && <TrashDialog setBuses={setBuses} onDismiss={() => setInTrash(false)} onLogout={onLogout} />}
      {action && <BusDialog {...action} onCancel={() => setAction(null)} onSaved={saved} onLogout={onLogout} />}
    </section>
  );
}

function TrashDialog({ setBuses, onDismiss, onLogout }) {
  const dialog = useRef(null);
  const [closing, setClosing] = useState(false);
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState('');
  const [trash, setTrash] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [attempt, setAttempt] = useState(0);

  function retry() {
    setFailed(false);
    setLoading(true);
    setAttempt(value => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get('/fleet/trash', { signal })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error('Invalid fleet response');
        if (!signal.aborted) setTrash(data);
      })
      .catch(() => { if (!signal.aborted) setFailed(true); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function saved(updated) {
    const id = action.bus.id;
    setTrash(items => items.filter(item => item.id !== id));
    if (updated) setBuses(items => [...items.filter(item => item.id !== id), updated].sort((a,b) => a.id.localeCompare(b.id)));
    setMessage(id + (updated ? ' restored to the fleet.' : ' permanently deleted.'));
    setAction(null);
  }

  function dismiss() {
    if (!action) setClosing(true);
  }

  return (
    <>
      <dialog ref={dialog} aria-labelledby="trash-title" data-closing={closing}
        onCancel={event => { event.preventDefault(); dismiss(); }}
        onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
        onAnimationEnd={event => { if (event.animationName === 'fleet-exit') onDismiss(); }}
        className="fleet-dialog m-auto w-[min(64rem,94vw)] rounded-2xl bg-white text-[#203440] shadow-xl backdrop:bg-slate-950/40">
        <div className="p-5 space-y-4" inert={closing}>
          <div className="flex items-center justify-between">
            <h2 id="trash-title" className="text-xl font-bold">Trash</h2>
            <button type="button" aria-label="Close Trash" onClick={dismiss}
              className="size-9 cursor-pointer rounded-lg text-2xl hover:bg-slate-100">&times;</button>
          </div>
          {message && <p role="status" className="rounded-lg bg-[#e5efec] text-[#225c51] p-3 text-sm">{message}</p>}
          {loading ? <p role="status">Loading Trash...</p> :
            failed ? <p role="alert">Could not load Trash. <button className="underline cursor-pointer" onClick={retry}>Try again</button></p> :
            trash.length ? <FleetTable rows={trash} inTrash setAction={setAction} setMessage={setMessage} /> :
            <p className="py-8 text-center text-slate-600">Trash is empty.</p>}
        </div>
      </dialog>
      {action && <BusDialog {...action} onCancel={() => setAction(null)} onSaved={saved} onLogout={onLogout} />}
    </>
  );
}

function FleetTable({ rows, inTrash = false, setAction, setMessage }) {
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-[#d8d8d3] bg-white overflow-x-auto">
      <table className="w-full text-left text-sm max-md:block">
        <thead className="bg-[#f8f9f8] text-[#586b75] uppercase text-xs max-md:sr-only">
          <tr>{['Bus ID', 'Plate & Model', 'Paired GPS', 'Status', 'Actions'].map(title => <th scope="col" className="p-4 last:text-right" key={title}>{title}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#e4e6e5] max-md:block">
          {rows.map(bus => (
            <tr key={bus.id} className="hover:bg-slate-50 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:p-4 max-md:gap-2">
              <th scope="row" className="md:p-4 whitespace-nowrap">{bus.id}</th>
              <td className="md:p-4 wrap-anywhere max-md:col-span-2">{bus.plate}<span className="block text-xs text-[#586b75]">{bus.model}</span></td>
              <td className="md:p-4 font-mono text-xs wrap-anywhere max-md:col-span-2"><span className="md:hidden">GPS </span>{bus.tracker}</td>
              <td className="md:p-4"><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ' + (bus.status === 'In Service' ? 'bg-[#e5efec] text-[#225c51]' : 'bg-[#f7ebdb] text-[#905a29]')}>{bus.status}</span></td>
              <td className="md:p-4 text-right whitespace-nowrap max-md:col-span-2">
                <button type="button" aria-label={(inTrash ? 'Restore ' : 'Edit ') + bus.id} onClick={() => { setMessage(''); setAction({ bus, restoring: inTrash }); }}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#b9cbd2] text-[#305667] text-sm font-semibold px-3 py-2 hover:bg-[#eaf1f3]">
                  {inTrash ? <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 4v7h7M3 11a9 9 0 1 1 2 7"/></svg> : <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16zM14 6l4 4"/></svg>}
                  {inTrash ? "Restore" : "Edit"}
                </button>
                <button type="button" aria-label={'Delete ' + bus.id} onClick={() => { setMessage(''); setAction({ bus, deleting: true, purge: inTrash }); }}
                  className="ml-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-red-200 text-red-700 text-sm font-semibold px-3 py-2 hover:bg-red-50">
                  <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>
                  {inTrash ? "Delete forever" : "Delete"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

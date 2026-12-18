import { useEffect, useRef, useState } from 'react';
import api from '../adminApi';

const fields = [
  ['plate', 'Plate number', 20],
  ['model', 'Bus model', 100],
  ['tracker', 'Paired GPS ID', 64],
];

function EditBus({ bus, onCancel, onSaved, onLogout }) {
  const dialog = useRef(null);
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
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setErrors({});
    try {
      const { data } = await api.patch('/fleet/' + encodeURIComponent(bus.id), values);
      if (data.id !== bus.id) throw new Error('Unexpected fleet response');
      onSaved(data);
    } catch (error) {
      const response = error.response;
      if ([401, 419].includes(response?.status)) setExpired(true);
      else if (response?.status === 422) setErrors(response.data.errors);
      else setErrors({ form: response?.status === 409 ? response.data.message : 'Could not save this bus. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  const input = 'mt-1.5 block w-full rounded-lg border border-[#cbd4d7] px-3 py-2.5 text-sm font-normal focus:outline-[#305667] aria-invalid:border-red-600';

  return (
    <dialog ref={dialog} aria-labelledby="edit-title" onCancel={event => saving ? event.preventDefault() : onCancel()}
      className="m-auto w-[min(27rem,92vw)] rounded-2xl bg-white text-[#203440] shadow-xl backdrop:bg-slate-950/40">
      <form onSubmit={save} className="p-6">
        <h2 id="edit-title" className="text-xl font-bold mb-5">Edit {bus.id}</h2>
        <fieldset disabled={saving || expired} className="space-y-4">
          {fields.map(([name, label, max]) => (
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
        {(errors.form || errors.status || expired) && (
          <p role="alert" className="text-red-700 text-sm mt-3">{expired ? 'Your session expired. Sign in again to edit the fleet.' : errors.form || errors.status[0]}</p>
        )}
        <div className="mt-6 flex justify-end gap-3 text-sm font-semibold">
          <button type="button" disabled={saving} onClick={onCancel} className="cursor-pointer rounded-lg border border-[#d8d8d3] px-4 py-2 hover:bg-slate-50">Cancel</button>
          {expired ? <button type="button" onClick={onLogout}>Sign in again</button> :
            <button disabled={saving} className="cursor-pointer rounded-lg bg-[#305667] px-4 py-2 text-white hover:bg-[#203440] disabled:opacity-60">{saving ? 'Saving...' : 'Save changes'}</button>}
        </div>
      </form>
    </dialog>
  );
}

export default function FleetManagement({ buses, setBuses, notice, onLogout }) {
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');

  function saved(updated) {
    setBuses(rows => rows.map(bus => bus.id === updated.id ? updated : bus));
    setEditing(null);
    setMessage(updated.id + ' updated successfully.');
  }

  return (
    <section className="space-y-5 text-[#203440]">
      <h2 className="text-xl font-bold">2. Fleet Management</h2>
      {notice}
      {message && <p role="status" className="rounded-lg bg-[#e5efec] text-[#225c51] p-3 text-sm">{message}</p>}
      {buses.length > 0 && (
        <div className="rounded-xl border border-[#d8d8d3] bg-white overflow-hidden">
          <table className="w-full text-left text-sm max-md:block">
            <thead className="bg-[#f8f9f8] text-[#586b75] uppercase text-xs max-md:sr-only">
              <tr>{['Bus ID', 'Plate & Model', 'Paired GPS', 'Status', 'Actions'].map(title => <th scope="col" className="p-4 last:text-right" key={title}>{title}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[#e4e6e5] max-md:block">
              {buses.map(bus => (
                <tr key={bus.id} className="hover:bg-slate-50 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:p-4 max-md:gap-2">
                  <th scope="row" className="md:p-4 whitespace-nowrap">{bus.id}</th>
                  <td className="md:p-4 wrap-anywhere max-md:col-span-2">{bus.plate}<span className="block text-xs text-[#586b75]">{bus.model}</span></td>
                  <td className="md:p-4 font-mono text-xs wrap-anywhere max-md:col-span-2"><span className="md:hidden">GPS </span>{bus.tracker}</td>
                  <td className="md:p-4"><span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ' + (bus.status === 'In Service' ? 'bg-[#e5efec] text-[#225c51]' : 'bg-[#f7ebdb] text-[#905a29]')}>{bus.status}</span></td>
                  <td className="md:p-4 text-right max-md:row-start-1 max-md:col-start-2">
                    <button type="button" aria-label={'Edit ' + bus.id} onClick={() => { setMessage(''); setEditing(bus); }}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#b9cbd2] text-[#305667] text-sm font-semibold px-3 py-2 hover:bg-[#eaf1f3]">
                      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16zM14 6l4 4"/></svg>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <EditBus bus={editing} onCancel={() => setEditing(null)} onSaved={saved} onLogout={onLogout} />}
    </section>
  );
}

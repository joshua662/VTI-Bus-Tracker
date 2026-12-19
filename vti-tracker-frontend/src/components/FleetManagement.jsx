import { useEffect, useRef, useState } from 'react';
import './FleetManagement.css';
import api from '../adminApi';

const fields = [
  ['plate', 'Plate number', 20, 'ABC 1234'],
  ['model', 'Bus model', 100, 'Volvo B8R'],
  ['tracker', 'Paired GPS ID', 64, 'GPS-10243'],
];

const createFields = [['id', 'Bus ID', 32, 'BUS-101'], ...fields];

const iconPaths = {
  add: 'M15 19H6a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v5M4 7h15M4 13h10M7 16h1M6 19v2h2v-2M19 14v8m-4-4h8',
  edit: 'M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16zM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  restore: 'M3 4v7h7M3 11a9 9 0 1 1 2 7',
  warning: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7v6m0 4h.01',
  success: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 12l3 3 5-6',
  close: 'M6 6l12 12M18 6 6 18',
  id: 'M10 3 6 21M18 3l-4 18M4 9h17M3 15h17',
  plate: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM6 12h2m3 0h2m3 0h2',
  model: 'M7 3h10a3 3 0 0 1 3 3v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3ZM4 7h16M4 13h16M7 16h1m8 0h1M6 19v2h2v-2m8 0v2h2v-2',
  tracker: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  status: 'M2 12h5l3-8 4 16 3-8h5',
};

function FleetIcon({ name, size = 18 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

function DialogClose({ onClick, disabled, label = 'Close dialog' }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="fleet-close">
      <FleetIcon name="close" size={16} />
    </button>
  );
}

function useFleetDialog() {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return dialog;
}

function FleetSuccessDialog({ message, onDismiss }) {
  const dialog = useFleetDialog();
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setClosing(true), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);

  function dismiss() {
    setClosing(true);
  }

  return (
    <dialog ref={dialog} aria-labelledby="fleet-success-title" aria-describedby="fleet-success-message"
      className="fleet-dialog w-[min(28rem,94vw)] text-center" data-tone="green" data-closing={closing}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onAnimationEnd={event => { if (event.animationName === 'fleet-exit') onDismiss(); }}>
      <div className="px-5 py-8 sm:p-9 sm:pt-10">
        <div className="fleet-action-icon"><FleetIcon name="success" size={32} /></div>
        <h2 id="fleet-success-title" className="mt-4 text-xl font-semibold sm:text-2xl">Success</h2>
        <p id="fleet-success-message" className="mt-2 wrap-anywhere text-balance text-sm leading-6 text-[#586b75] sm:text-base">
          {message}
        </p>
      </div>
      <DialogClose label="Close success message" onClick={dismiss} disabled={closing} />
    </dialog>
  );
}

function EmptyTrash() {
  return (
    <div role="status" className="m-auto flex max-w-md flex-col items-center py-8 text-center">
      <div className="relative mb-6 grid size-24 place-items-center rounded-full bg-[#eaf1f3] text-[#305667]">
        <svg aria-hidden="true" width="52" height="52" viewBox="0 0 48 48" fill="none"
          stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="5" width="32" height="34" rx="6" />
          <path d="M8 14h32M8 27h32M24 14v13M20 10h8M12 39v4h4v-4M32 39v4h4v-4M4 17v6m40-6v6" />
          <path d="M14 33h3m14 0h3" strokeWidth="3.5" />
        </svg>
        <span className="absolute -right-1 bottom-0 grid size-9 place-items-center rounded-full border-2 border-white bg-[#305667] text-white">
          <FleetIcon name="restore" size={19} />
        </span>
      </div>
      <h3 className="text-xl font-bold sm:text-2xl">Trash is empty</h3>
      <p className="mt-2 max-w-sm text-balance text-sm leading-6 text-[#586b75] sm:text-base">
        Buses you remove from the fleet appear here. You can restore them or delete them permanently.
      </p>
    </div>
  );
}

function dialogDetails({ creating, bus, deleting, restoring, purge }) {
  if (creating) return {
    title: 'Add Vehicle', icon: 'add', tone: 'green', submit: 'Add & Pair',
    description: 'Enter the bus details and pair its GPS tracker to add it to the fleet.',
  };
  if (restoring) return {
    title: 'Restore ' + bus.id + '?', icon: 'restore', tone: 'green', submit: 'Restore bus',
    description: 'This bus will return to the fleet with its saved status and GPS pairing.',
  };
  if (purge) return {
    title: 'Delete ' + bus.id + ' forever?', icon: 'trash', tone: 'red', submit: 'Delete permanently',
    description: 'This permanently deletes the bus and its GPS pairing. This cannot be undone.',
  };
  if (deleting) return {
    title: 'Move ' + bus.id + ' to Trash?', icon: 'warning', tone: 'amber', submit: 'Move to Trash',
    description: 'You can restore this bus from Trash. Its ID, plate and GPS tracker will stay reserved.',
  };
  return {
    title: 'Edit Vehicle', icon: 'edit', tone: 'amber', submit: 'Save changes',
    description: 'Update the vehicle details, GPS pairing or service status for ' + bus.id + '.',
  };
}

function BusDialog(props) {
  const { creating, bus, deleting, restoring, purge, onCancel, onSaved, onLogout } = props;
  const { title, icon, tone, submit, description } = dialogDetails(props);
  const dialog = useFleetDialog();
  const [closing, setClosing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [expired, setExpired] = useState(false);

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

  const confirming = deleting || restoring;
  const busy = saving || !!closing;

  return (
    <dialog ref={dialog} aria-labelledby="bus-title" aria-describedby="bus-description" data-tone={tone}
      onCancel={event => { event.preventDefault(); cancel(); }}
      data-closing={!!closing} onAnimationEnd={event => {
        if (event.animationName === 'fleet-exit') closing?.();
      }}
      className={`fleet-dialog ${confirming ? 'w-[min(34rem,94vw)]' : 'w-[min(42rem,94vw)]'}`}>
      <form onSubmit={save} className="px-5 pt-5 sm:p-9">
        <header className="text-center">
          <div className="fleet-action-icon"><FleetIcon name={icon} size={30} /></div>
          <h2 id="bus-title" className="mt-2.5 wrap-anywhere text-xl font-semibold sm:mt-4 sm:text-2xl">{title}</h2>
          <p id="bus-description" className="mx-auto mt-1 max-w-md wrap-anywhere text-balance text-sm leading-5 text-[#586b75] sm:mt-2 sm:text-base">
            {confirming && <strong className="mb-1 block">{bus.model} ({bus.plate})</strong>}
            {description}
          </p>
        </header>
        {!confirming && (
          <fieldset disabled={busy || expired} className="mt-3 grid min-w-0 gap-2.5 text-sm font-semibold sm:mt-6 sm:grid-cols-2 sm:gap-5">
            {(creating ? createFields : fields).map(([name, label, max, example]) => (
              <label key={name} className="min-w-0">
                {label}
                <span className="fleet-field">
                  <FleetIcon name={name} />
                  <input required name={name} defaultValue={bus[name]} maxLength={max} placeholder={'e.g. ' + example}
                    aria-invalid={!!errors[name]} aria-describedby={errors[name] ? name + '-error' : undefined} />
                </span>
                {errors[name] && <span role="alert" id={name + '-error'} className="mt-1 block text-xs text-red-700">{errors[name][0]}</span>}
              </label>
            ))}
            <label className={creating ? 'sm:col-span-2' : ''}>
              Status
              <span className="fleet-field">
                <FleetIcon name="status" />
                <select name="status" defaultValue={bus.status}>
                  <option>In Service</option>
                  <option>Maintenance</option>
                  <option>Out of Service</option>
                </select>
              </span>
            </label>
          </fieldset>
        )}
        {(errors.form || errors.status || expired) && (
          <p role="alert" className="text-red-700 text-sm mt-3">{expired ? 'Your session expired. Sign in again to edit the fleet.' : errors.form || errors.status[0]}</p>
        )}
        <div className="fleet-actions bg-white">
          <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
          {expired ? <button type="button" onClick={onLogout}>Sign in again</button> :
            <button type="submit" disabled={busy}>{saving ? (deleting ? 'Working...' : 'Saving...') : submit}</button>}
        </div>
        <DialogClose onClick={cancel} disabled={busy} />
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
      setMessage(updated.id + ' was added to the fleet and paired with ' + updated.tracker + '.');
    } else if (!updated) {
      const id = action.bus.id;
      setBuses(rows => rows.filter(bus => bus.id !== id));
      setMessage(id + ' was moved to Trash.');
    } else {
      setBuses(rows => rows.map(bus => bus.id === updated.id ? updated : bus));
      setMessage('Changes to ' + updated.id + ' were saved.');
    }
    setAction(null);
  }

  return (
    <section className="space-y-5 text-[#203440]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">2. Fleet Management</h2>
        <button type="button" aria-label="Trash" title="Trash" aria-haspopup="dialog" onClick={() => setInTrash(true)}
          className="ml-auto inline-flex items-center justify-center rounded-lg border border-[#b9cbd2] px-3 py-2.5 text-sm font-semibold cursor-pointer hover:bg-slate-50">
          <FleetIcon name="trash" size={15} />
        </button>
        <button type="button" onClick={() => setAction({ creating: true, bus: { status: 'Out of Service' } })}
          className="cursor-pointer rounded-lg bg-[#305667] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203440]">
          <span aria-hidden="true">+ </span>Add Vehicle &amp; Pair Hardware
        </button>
      </div>
      {notice}
      <FleetTable rows={buses} setAction={setAction} />
      {inTrash && <TrashDialog setBuses={setBuses} onSuccess={setMessage} onDismiss={() => setInTrash(false)} onLogout={onLogout} />}
      {action && <BusDialog {...action} onCancel={() => setAction(null)} onSaved={saved} onLogout={onLogout} />}
      {message && <FleetSuccessDialog message={message} onDismiss={() => setMessage('')} />}
    </section>
  );
}

function TrashDialog({ setBuses, onSuccess, onDismiss, onLogout }) {
  const dialog = useFleetDialog();
  const [closing, setClosing] = useState(false);
  const [action, setAction] = useState(null);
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

  function saved(updated) {
    const id = action.bus.id;
    setTrash(items => items.filter(item => item.id !== id));
    if (updated) setBuses(items => [...items.filter(item => item.id !== id), updated].sort((a,b) => a.id.localeCompare(b.id)));
    onSuccess(id + (updated ? ' was restored to the fleet.' : ' was permanently deleted.'));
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
        className="fleet-dialog w-[min(72rem,94vw)]">
        <div className="flex min-h-[min(30rem,85dvh)] max-h-[90dvh] flex-col" inert={closing}>
          <div className="flex shrink-0 items-center justify-between border-b border-[#e4e6e5] px-5 py-4 sm:px-8 sm:py-5">
            <h2 id="trash-title" className="flex items-center gap-3 text-xl font-bold sm:text-2xl">
              <FleetIcon name="trash" size={23} /> Trash
            </h2>
            <DialogClose label="Close Trash" onClick={dismiss} />
          </div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:px-8 sm:py-6">
            {loading ? <p role="status" className="m-auto">Loading Trash...</p> :
              failed ? <p role="alert" className="m-auto">Could not load Trash. <button className="underline cursor-pointer" onClick={retry}>Try again</button></p> :
              trash.length ? <FleetTable rows={trash} inTrash setAction={setAction} /> :
              <EmptyTrash />}
          </div>
        </div>
      </dialog>
      {action && <BusDialog {...action} onCancel={() => setAction(null)} onSaved={saved} onLogout={onLogout} />}
    </>
  );
}

function FleetTable({ rows, inTrash = false, setAction }) {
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
                <button type="button" aria-label={(inTrash ? 'Restore ' : 'Edit ') + bus.id} onClick={() => setAction({ bus, restoring: inTrash })}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#b9cbd2] text-[#305667] text-sm font-semibold px-3 py-2 hover:bg-[#eaf1f3]">
                  <FleetIcon name={inTrash ? 'restore' : 'edit'} size={16} />
                  {inTrash ? "Restore" : "Edit"}
                </button>
                <button type="button" aria-label={'Delete ' + bus.id} onClick={() => setAction({ bus, deleting: true, purge: inTrash })}
                  className="ml-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-red-200 text-red-700 text-sm font-semibold px-3 py-2 hover:bg-red-50">
                  <FleetIcon name="trash" size={15} />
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

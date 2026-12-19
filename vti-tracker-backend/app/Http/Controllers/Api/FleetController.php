<?php

namespace App\Http\Controllers\Api;

use App\Models\FleetBus;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FleetController
{
    private function requireAdmin(Request $request): void
    {
        $localDemo = app()->environment('local') && $request->session()->get('local_demo');
        abort_unless($request->user() || $localDemo, 401);
    }

    public function index(Request $request)
    {
        $this->requireAdmin($request);

        return FleetBus::orderBy('id')->get();
    }

    public function trash(Request $request)
    {
        $this->requireAdmin($request);

        return FleetBus::onlyTrashed()->latest('deleted_at')->get();
    }

    public function restore(Request $request, string $id)
    {
        $this->requireAdmin($request);
        abort_unless(FleetBus::onlyTrashed()->whereKey($id)->restore(), 404);

        return FleetBus::findOrFail($id);
    }

    public function purge(Request $request, string $id)
    {
        $this->requireAdmin($request);
        abort_unless(FleetBus::whereNotNull('deleted_at')->whereKey($id)->forceDelete(), 404);

        return response()->noContent();
    }

    public function destroy(Request $request, FleetBus $bus)
    {
        $this->requireAdmin($request);
        $bus->delete();

        return response()->noContent();
    }

    public function store(Request $request)
    {
        return response()->json($this->saveBus($request, new FleetBus()), 201);
    }

    public function update(Request $request, FleetBus $bus)
    {
        return $this->saveBus($request, $bus);
    }

    private function saveBus(Request $request, FleetBus $bus): FleetBus
    {
        $this->requireAdmin($request);

        $fields = $bus->exists ? ['plate', 'tracker'] : ['id', 'plate', 'tracker'];
        foreach ($fields as $field) {
            if (is_string($request->input($field))) {
                $request->merge([$field => strtoupper(trim($request->input($field)))]);
            }
        }

        $values = $request->validate([
            'id' => $bus->exists ? ['exclude'] : ['required', 'string', 'max:32', 'regex:/^[A-Z0-9][A-Z0-9_-]*$/', Rule::unique('fleet_buses')],
            'plate' => ['required', 'string', 'max:20', 'regex:/^[A-Z0-9][A-Z0-9 -]*$/', Rule::unique('fleet_buses')->ignore($bus)],
            'model' => ['required', 'string', 'max:100'],
            'tracker' => ['required', 'string', 'max:64', 'regex:/^[A-Z0-9][A-Z0-9._:-]*$/', Rule::unique('fleet_buses')->ignore($bus)],
            'status' => ['required', Rule::in(['In Service', 'Maintenance', 'Out of Service'])],
        ], [
            'plate.unique' => 'This plate is already assigned to another bus.',
            'tracker.unique' => 'This GPS tracker is already paired with another bus.',
        ]);

        try {
            if (!$bus->exists) {
                $bus->id = $values['id'];
                unset($values['id']);
                $bus->driver = 'Unassigned';
                $bus->route = 'Unassigned';
                $bus->speed = 0;
            }
            $bus->fill($values)->save();
        } catch (UniqueConstraintViolationException) {
            abort(409, 'This bus ID, plate or tracker was just assigned to another bus.');
        }

        return $bus;
    }
}

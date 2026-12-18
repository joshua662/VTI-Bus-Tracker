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

    public function update(Request $request, FleetBus $bus)
    {
        $this->requireAdmin($request);

        foreach (['plate', 'tracker'] as $field) {
            if (is_string($request->input($field))) {
                $request->merge([$field => strtoupper(trim($request->input($field)))]);
            }
        }

        $values = $request->validate([
            'plate' => ['required', 'string', 'max:20', 'regex:/^[A-Z0-9][A-Z0-9 -]*$/', Rule::unique('fleet_buses')->ignore($bus)],
            'model' => ['required', 'string', 'max:100'],
            'tracker' => ['required', 'string', 'max:64', 'regex:/^[A-Z0-9][A-Z0-9._:-]*$/', Rule::unique('fleet_buses')->ignore($bus)],
            'status' => ['required', Rule::in(['In Service', 'Maintenance', 'Out of Service'])],
        ], [
            'plate.unique' => 'This plate is already assigned to another bus.',
            'tracker.unique' => 'This GPS tracker is already paired with another bus.',
        ]);

        try {
            $bus->update($values);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'This plate or tracker was just assigned to another bus.');
        }

        return $bus;
    }
}

<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FleetTest extends TestCase
{
    use RefreshDatabase;

    public function test_login_edit_reload_and_logout(): void
    {
        $admin = User::factory()->create();
        $this->getJson('/api/fleet')->assertUnauthorized();
        $this->patchJson('/api/fleet/BUS-101', [])->assertUnauthorized();
        $this->postJson('/api/admin/login', ['username' => $admin->email, 'password' => 'password'])->assertOk();
        $bus = $this->getJson('/api/fleet')->assertOk()->assertJsonCount(4)->json('0');
        $changes = ['plate' => 'ABC-999', 'tracker' => 'GPS-700', 'model' => 'New Model', 'status' => 'Maintenance'];
        $this->patchJson('/api/fleet/BUS-101', $changes + ['id' => 'BUS-102', 'speed' => 99])
            ->assertOk()->assertJson($changes + ['id' => 'BUS-101', 'speed' => $bus['speed']]);
        $this->assertDatabaseHas('fleet_buses', $changes + ['id' => 'BUS-101']);
        $this->getJson('/api/fleet')->assertJsonPath('0.model', 'New Model');
        $this->postJson('/api/logout')->assertNoContent();
        $this->getJson('/api/fleet')->assertUnauthorized();
    }

    public function test_reject_conflicts_and_invalid_fields_without_changing_the_bus(): void
    {
        $this->actingAs(User::factory()->create());
        $this->patchJson('/api/fleet/BUS-101', [
            'plate' => 'vti-8802', 'model' => ' ', 'tracker' => 'obd-gps-9921', 'status' => 'Unknown',
        ])->assertUnprocessable()->assertJsonValidationErrors(['plate', 'tracker', 'model', 'status']);
        $this->assertDatabaseHas('fleet_buses', ['id' => 'BUS-101', 'plate' => 'VTI-8801']);
        $bus = $this->getJson('/api/fleet')->json('0');
        $this->patchJson('/api/fleet/BUS-101', $bus)->assertOk();
    }
}

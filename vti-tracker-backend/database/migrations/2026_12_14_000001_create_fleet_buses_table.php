<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fleet_buses', function (Blueprint $table) {
            $table->string('id', 32)->primary();
            $table->string('plate', 20)->unique();
            $table->string('model', 100);
            $table->string('tracker', 64)->unique();
            $table->string('status', 32);
            $table->unsignedSmallInteger('speed')->default(0);
            $table->string('driver');
            $table->string('route');
            $table->timestamps();
        });

        // Preserve the four vehicles originally displayed in the dashboard.
        foreach ([
            ['BUS-101', 'VTI-8801', 'Volvo 9700', 'OBD-GPS-4412', 'In Service', 42, 'Arthur Pendelton', 'Campus Line Alpha'],
            ['BUS-102', 'VTI-8802', 'Scania Touring', 'OBD-GPS-9921', 'In Service', 38, 'Elena Rostova', 'Express Downtown'],
            ['BUS-103', 'VTI-8803', 'Mercedes Tourismo', 'OBD-GPS-1092', 'Maintenance', 0, 'Unassigned', 'Unassigned'],
            ['BUS-104', 'VTI-8804', "MAN Lion's Coach", 'OBD-GPS-7734', 'In Service', 55, 'Marcus Kane', 'Northlink Shuttle'],
        ] as [$id, $plate, $model, $tracker, $status, $speed, $driver, $route]) {
            DB::table('fleet_buses')->insert(compact(
                'id', 'plate', 'model', 'tracker', 'status', 'speed', 'driver', 'route'
            ) + ['created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('fleet_buses');
    }
};

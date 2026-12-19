<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\FleetController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::prefix('api')->group(function () {
    Route::get('/csrf-cookie', fn () => response()->noContent());
    Route::post('/admin/login', [AuthController::class, 'login']);
    Route::post('/logout', function (Request $request) {
        auth()->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    });
    Route::get('/fleet', [FleetController::class, 'index']);
    Route::get('/fleet/trash', [FleetController::class, 'trash']);
    Route::post('/fleet/trash/{id}/restore', [FleetController::class, 'restore']);
    Route::delete('/fleet/trash/{id}', [FleetController::class, 'purge']);
    Route::post('/fleet', [FleetController::class, 'store']);
    Route::delete('/fleet/{bus}', [FleetController::class, 'destroy']);
    Route::patch('/fleet/{bus}', [FleetController::class, 'update']);
});

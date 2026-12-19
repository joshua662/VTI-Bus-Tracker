<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FleetBus extends Model
{
    use \Illuminate\Database\Eloquent\SoftDeletes;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['plate', 'model', 'tracker', 'status'];
}

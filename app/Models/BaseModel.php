<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/**
 * Base for every app model: UUID v7 primary key, everything but `id` mass assignable
 * (input is always validated by FormRequests before it reaches a model).
 */
abstract class BaseModel extends Model
{
    use HasUuids;

    /** @var list<string> */
    protected $guarded = ['id'];
}

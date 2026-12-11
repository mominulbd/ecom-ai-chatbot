<?php

declare(strict_types=1);

namespace App\Http\Requests\Couriers;

class TestCourierRequest extends ManageCouriersRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [];
    }
}

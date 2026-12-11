<?php

declare(strict_types=1);

namespace App\Http\Requests\Workspace;

use App\Support\Phone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Create a workspace (onboarding "business" step, POST /api/v1/workspaces). Any signed-in user may create one.
 */
class StoreWorkspaceRequest extends FormRequest
{
    public const array BUSINESS_TYPES = ['fashion', 'cosmetics', 'gadgets', 'food', 'home_decor', 'kids', 'books', 'other'];

    public const array DISTRICTS = [
        'Bagerhat', 'Bandarban', 'Barguna', 'Barishal', 'Bhola', 'Bogura', 'Brahmanbaria', 'Chandpur', 'Chapainawabganj',
        'Chattogram', 'Chuadanga', "Cox's Bazar", 'Cumilla', 'Dhaka', 'Dinajpur', 'Faridpur', 'Feni', 'Gaibandha', 'Gazipur',
        'Gopalganj', 'Habiganj', 'Jamalpur', 'Jashore', 'Jhalokathi', 'Jhenaidah', 'Joypurhat', 'Khagrachhari', 'Khulna',
        'Kishoreganj', 'Kurigram', 'Kushtia', 'Lakshmipur', 'Lalmonirhat', 'Madaripur', 'Magura', 'Manikganj', 'Meherpur',
        'Moulvibazar', 'Munshiganj', 'Mymensingh', 'Naogaon', 'Narail', 'Narayanganj', 'Narsingdi', 'Natore', 'Netrokona',
        'Nilphamari', 'Noakhali', 'Pabna', 'Panchagarh', 'Patuakhali', 'Pirojpur', 'Rajbari', 'Rajshahi', 'Rangamati',
        'Rangpur', 'Satkhira', 'Shariatpur', 'Sherpur', 'Sirajganj', 'Sunamganj', 'Sylhet', 'Tangail', 'Thakurgaon',
    ];

    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            /** Business / shop name shown to customers. */
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'business_type' => ['nullable', 'string', Rule::in(self::BUSINESS_TYPES)],
            /** Bangladeshi mobile number, any common format (stored as E.164). */
            'phone' => ['nullable', 'string', 'max:20', function (string $attribute, mixed $value, \Closure $fail): void {
                if (filled($value) && ! Phone::isValidBd((string) $value)) {
                    $fail(__('workspace.onboarding.errors.phone'));
                }
            }],
            'district' => ['nullable', 'string', Rule::in(self::DISTRICTS)],
            /** Facebook page or website URL. */
            'website' => ['nullable', 'string', 'max:255'],
            'default_locale' => ['nullable', Rule::in(['bn', 'en'])],
            'logo' => ['nullable', 'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'],
            'order_keywords' => ['nullable', 'array', 'max:20'],
            'order_keywords.*' => ['string', 'max:40'],
            'product_categories' => ['nullable', 'array', 'max:20'],
            'product_categories.*' => ['string', 'max:40'],
            'team_size' => ['nullable', Rule::in(['1', '2-3', '3-5', '6-10', '10+'])],
            'monthly_orders' => ['nullable', Rule::in(['0-100', '100-300', '300-1000', '1000+'])],
        ];
    }
}

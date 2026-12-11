<?php

declare(strict_types=1);

namespace App\Http\Requests\Commerce;

use App\Models\ProductCategory;
use App\Support\Tenancy\CurrentWorkspace;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('manage-workspace');
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        /** @var ProductCategory|null $category */
        $category = $this->route('category');

        return [
            'name' => ['required', 'string', 'max:80', Rule::unique('product_categories', 'name')
                ->where('workspace_id', CurrentWorkspace::id())->ignore($category?->id)],
            'name_en' => ['nullable', 'string', 'max:80'],
            'synonyms' => ['sometimes', 'array', 'max:30'],
            'synonyms.*' => ['string', 'max:40'],
            'position' => ['sometimes', 'integer'],
        ];
    }

    /**
     * The validated input in the shape SaveCategory::handle() takes (null = keep the current value).
     *
     * @return array{name: string, name_en: string|null, synonyms: list<string>|null, position: int|null}
     */
    public function payload(): array
    {
        return [
            'name' => $this->validated('name'),
            'name_en' => $this->validated('name_en'),
            'synonyms' => $this->validated('synonyms'),
            'position' => $this->validated('position'),
        ];
    }
}

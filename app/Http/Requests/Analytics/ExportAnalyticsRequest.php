<?php

declare(strict_types=1);

namespace App\Http\Requests\Analytics;

use App\Actions\Analytics\ExportAnalyticsCsv;
use Illuminate\Validation\Rule;

class ExportAnalyticsRequest extends AnalyticsFilterRequest
{
    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return parent::rules() + [
            /** Which table: conversations, sales, team, ai_usage, daily, top_products, intents, unanswered, top_posts, providers, whatsapp, orders_by_status. */
            'report' => ['required', Rule::in(ExportAnalyticsCsv::REPORTS)],
        ];
    }
}

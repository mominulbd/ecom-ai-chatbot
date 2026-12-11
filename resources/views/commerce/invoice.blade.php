@php
    use App\Support\Money;
    use App\Support\BanglaDigits;
    use App\Services\Commerce\BdGeo;
    $loc = $workspace->default_locale ?? 'bn';
    app()->setLocale($loc);
    $size = $settings->invoice_size === 'a4' ? 'A4' : 'A5';
@endphp
<!DOCTYPE html>
<html lang="{{ $loc }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ __('commerce.invoice.title') }} #{{ $settings->order_prefix }}{{ $order->number }}</title>
    <style>
        @page { size: {{ $size }}; margin: 12mm; }
        body { font-family: "Noto Sans Bengali", Inter, system-ui, sans-serif; color: #0f172a; font-size: 13px; margin: 0; padding: 16px; }
        .wrap { max-width: {{ $size === 'A4' ? '760px' : '540px' }}; margin: 0 auto; }
        .row { display: flex; justify-content: space-between; gap: 16px; }
        h1 { font-size: 20px; margin: 0 0 4px; }
        .muted { color: #64748b; }
        table { width: 100%; border-collapse: collapse; margin-top: 16px; }
        th, td { padding: 8px 4px; border-bottom: 1px solid #e2e8f0; text-align: left; }
        th { font-size: 11px; text-transform: uppercase; color: #64748b; }
        .num { text-align: right; white-space: nowrap; }
        .total td { font-weight: 700; font-size: 15px; border-bottom: 0; }
        .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-top: 16px; }
        @media print { body { padding: 0; } .no-print { display: none; } }
    </style>
</head>
<body>
<div class="wrap">
    <div class="row">
        <div>
            <h1>{{ $workspace->name }}</h1>
            <div class="muted">{{ $workspace->phone ? BanglaDigits::localize(\App\Support\Phone::toLocal($workspace->phone) ?? $workspace->phone, $loc) : '' }}</div>
        </div>
        <div style="text-align:right">
            <h1>{{ __('commerce.invoice.title') }}</h1>
            <div class="muted">#{{ $settings->order_prefix }}{{ $order->number }} · {{ BanglaDigits::localize($order->created_at->timezone('Asia/Dhaka')->format('d/m/Y'), $loc) }}</div>
        </div>
    </div>
    <div class="box">
        <strong>{{ $order->customer_name }}</strong> · {{ BanglaDigits::localize(\App\Support\Phone::toLocal($order->customer_phone) ?? $order->customer_phone, $loc) }}<br>
        {{ $order->shipping_address }}@if($order->area), {{ BdGeo::areaLabel($order->area, $loc) }}@endif @if($order->district), {{ BdGeo::districtLabel($order->district, $loc) }}@endif
    </div>
    <table>
        <thead><tr><th>{{ __('commerce.invoice.item') }}</th><th class="num">{{ __('commerce.invoice.qty') }}</th><th class="num">{{ __('commerce.invoice.price') }}</th><th class="num">{{ __('commerce.invoice.amount') }}</th></tr></thead>
        <tbody>
        @foreach($order->items as $item)
            <tr>
                <td>{{ $item->product_name }}@if($item->variant_title)<div class="muted">{{ $item->variant_title }}</div>@endif @if($item->sku)<div class="muted" style="font-family:monospace">{{ $item->sku }}</div>@endif</td>
                <td class="num">{{ BanglaDigits::localize($item->quantity, $loc) }}</td>
                <td class="num">{{ Money::format($item->unit_price_minor, $loc) }}</td>
                <td class="num">{{ Money::format($item->line_total_minor, $loc) }}</td>
            </tr>
        @endforeach
        <tr><td colspan="3">{{ __('commerce.invoice.subtotal') }}</td><td class="num">{{ Money::format($order->subtotal_minor, $loc) }}</td></tr>
        <tr><td colspan="3">{{ __('commerce.invoice.delivery') }}@if($order->deliveryZone) · {{ $order->deliveryZone->name }}@endif</td><td class="num">{{ Money::format($order->delivery_charge_minor, $loc) }}</td></tr>
        @if($order->discount_minor > 0)
            <tr><td colspan="3">{{ __('commerce.invoice.discount') }}</td><td class="num">-{{ Money::format($order->discount_minor, $loc) }}</td></tr>
        @endif
        <tr class="total"><td colspan="3">{{ __('commerce.invoice.cod_total') }}</td><td class="num">{{ Money::format($order->total_minor, $loc) }}</td></tr>
        </tbody>
    </table>
    @if($order->note)<p class="muted">{{ __('commerce.invoice.note') }}: {{ $order->note }}</p>@endif
    <p class="muted" style="margin-top:24px;text-align:center">{{ __('commerce.invoice.thanks') }}</p>
    <p class="no-print" style="text-align:center"><button onclick="window.print()">{{ __('commerce.invoice.print') }}</button></p>
</div>
</body>
</html>

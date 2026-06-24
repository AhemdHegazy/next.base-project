<?php

namespace Database\Seeders;

use App\Models\BankAccount;
use App\Models\Currency;
use App\Models\InvoiceBranding;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo finance scaffolding required before invoices can be issued:
 *   - one bank account per billing currency (EGP, SAR, USD) so invoices
 *     can reference a matching-currency `bank_account_id`;
 *   - the singleton `invoice_brandings` row (signature + footer), which
 *     invoices snapshot at creation time.
 *
 * Idempotent: bank accounts keyed on `account_number`, branding created
 * only when the table is empty (it is a singleton).
 */
class DemoFinanceSetupSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $this->seedBankAccounts();
            $this->seedBranding();
        });
    }

    private function seedBankAccounts(): void
    {
        $accounts = [
            [
                'code' => 'EGP',
                'account_name' => 'Rigid Engineering Consultants',
                'bank_name' => 'Commercial International Bank (CIB)',
                'branch' => 'Sheikh Zayed',
                'account_number' => '100000000111',
                'iban' => 'EG380019000500000000100000111',
                'swift_bic' => 'CIBEEGCX',
                'is_default' => true,
            ],
            [
                'code' => 'SAR',
                'account_name' => 'Rigid Engineering Consultants',
                'bank_name' => 'Al Rajhi Bank',
                'branch' => 'Riyadh Olaya',
                'account_number' => '200000000222',
                'iban' => 'SA0380000000608010167519',
                'swift_bic' => 'RJHISARI',
                'is_default' => false,
            ],
            [
                'code' => 'USD',
                'account_name' => 'Rigid Engineering Consultants',
                'bank_name' => 'HSBC Egypt',
                'branch' => 'New Cairo',
                'account_number' => '300000000333',
                'iban' => 'EG120003000500000300000000333',
                'swift_bic' => 'EBBKEGCX',
                'is_default' => false,
            ],
        ];

        foreach ($accounts as $row) {
            $currency = Currency::where('code', $row['code'])->first();
            if ($currency === null) {
                continue; // CurrencySeeder guarantees these, but stay defensive.
            }

            BankAccount::firstOrCreate(
                ['account_number' => $row['account_number']],
                [
                    'account_name' => $row['account_name'],
                    'bank_name' => $row['bank_name'],
                    'branch' => $row['branch'],
                    'iban' => $row['iban'],
                    'swift_bic' => $row['swift_bic'],
                    'currency_id' => $currency->id,
                    'is_default' => $row['is_default'],
                    'is_active' => true,
                    'extra_info' => 'Demo account for '.$row['code'].' billing.',
                ],
            );
        }
    }

    private function seedBranding(): void
    {
        if (InvoiceBranding::query()->exists()) {
            return; // Singleton — never create a second row.
        }

        InvoiceBranding::create([
            'signature_html' => "For Rigid Engineering Consultants\nMohamed Ragab\nOperations Director",
            'footer_html' => "Mail: info@rigid-consultants.com\nTel/Fax: (+202) 37040190\nAddress: 27 Mabossen Residence - Giza",
        ]);
    }
}

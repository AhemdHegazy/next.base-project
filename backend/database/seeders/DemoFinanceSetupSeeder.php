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
        // Demo banking rows. Bank names are invented, and the IBANs are
        // deliberately malformed (a DEMO marker where the check digits and
        // bank code belong) so they can never pass IBAN validation and can
        // never be mistaken for a real account. A fake number carrying a
        // *valid* checksum would be worse than an obviously invalid one.
        $company = config('brand.company');

        $accounts = [
            [
                'code' => 'EGP',
                'account_name' => $company,
                'bank_name' => 'Nile Commercial Bank',
                'branch' => 'Sheikh Zayed',
                'account_number' => '100000000111',
                'iban' => 'EG00DEMO0000000000100000111',
                'swift_bic' => 'DEMOEGCX',
                'is_default' => true,
            ],
            [
                'code' => 'SAR',
                'account_name' => $company,
                'bank_name' => 'Gulf Union Bank',
                'branch' => 'Riyadh Olaya',
                'account_number' => '200000000222',
                'iban' => 'SA00DEMO0000000200000222',
                'swift_bic' => 'DEMOSARI',
                'is_default' => false,
            ],
            [
                'code' => 'USD',
                'account_name' => $company,
                'bank_name' => 'Cairo Mercantile Bank',
                'branch' => 'New Cairo',
                'account_number' => '300000000333',
                'iban' => 'EG00DEMO0000000000300000333',
                'swift_bic' => 'DEMOEGCA',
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

        // Built from config('brand.*') so the seeded singleton and
        // InvoiceBrandingService's own defaults can never disagree.
        $company = config('brand.company');

        InvoiceBranding::create([
            'signature_html' => "For {$company}\n".config('brand.signatory'),
            'footer_html' => 'Mail: '.config('brand.mail')."\n"
                .'Tel/Fax: '.config('brand.phone')."\n"
                .'Address: '.config('brand.address'),
        ]);
    }
}

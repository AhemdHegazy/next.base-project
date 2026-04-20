<?php

namespace App\Enums;

/**
 * Non-billable hour categories from the customer's existing Excel
 * timesheets (`AUGUST - ABDLAAH MAHDY.xls` and friends).
 *
 * These are the rows below the project rows on the timesheet grid:
 * hours the engineer logs that aren't tied to a specific paid project
 * (vacation, illness, internal training, etc.).
 */
enum NonBillableCategory: string
{
    case GeneralOffice = 'general_office';
    case GeneralEngineering = 'general_engineering';
    case GeneralMarketing = 'general_marketing';
    case StandardDetails = 'standard_details';
    case SeminarsAndCourses = 'seminars_and_courses';
    case IllnessAndMedical = 'illness_and_medical';
    case Vacation = 'vacation';
    case StatutoryHolidays = 'statutory_holidays';
    case TimeInLieu = 'time_in_lieu';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::GeneralOffice => 'General Office',
            self::GeneralEngineering => 'General Engineering',
            self::GeneralMarketing => 'General Marketing',
            self::StandardDetails => 'Standard Details',
            self::SeminarsAndCourses => 'Seminars and Courses',
            self::IllnessAndMedical => 'Illness and Medical',
            self::Vacation => 'Vacation',
            self::StatutoryHolidays => 'Statutory Holidays',
            self::TimeInLieu => 'Time in Lieu',
            self::Other => 'Other',
        };
    }

    public static function values(): array
    {
        return array_map(fn (self $c) => $c->value, self::cases());
    }
}

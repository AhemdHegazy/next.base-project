<?php

namespace App\Exceptions;

use DomainException;

/**
 * A bulk save touched a day that is already submitted or approved.
 *
 * Distinct from a plain validation failure on purpose. The timesheet grid
 * autosaves every two seconds and there are two wipe-and-replace callers,
 * so a second tab (or a stale cache) submitting the week out from under an
 * open editor is routine rather than exceptional. The controller maps this
 * to `TIMESHEET_DATE_LOCKED`, which tells the client "refetch the sheet"
 * instead of "your data is wrong".
 */
class LockedTimesheetDateException extends DomainException
{
}

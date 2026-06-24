<?php

namespace App\Enums;

enum ProjectAttachmentType: string
{
    case Contract = 'Contract';
    case Drawing = 'Drawing';
    case Invoice = 'Invoice';
    case Receipt = 'Receipt';
    case Permit = 'Permit';
    case Report = 'Report';
    case Other = 'Other';
    case Offer = 'Offer';
    case DraftInvoice = 'DraftInvoice';
}

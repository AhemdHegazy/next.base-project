import React, { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/**
 * Egyptian Phone Number Input Component
 * 
 * Restricts input to Egyptian phone numbers only.
 * Accepts: 01XXXXXXXXX (11 digits)
 * Stores: +201XXXXXXXXX (E.164 format)
 * 
 * Valid prefixes: 010, 011, 012, 015
 */
interface EgyptianPhoneInputProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  label?: string;
  required?: boolean;
  className?: string;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
}

// Regex pattern for Egyptian phone numbers
const EGYPTIAN_PHONE_PATTERN = /^(?:\+20|0)?1[0125][0-9]{8}$/;

/**
 * Normalize phone number to E.164 format (+201XXXXXXXXX)
 */
const normalizePhone = (phone: string): string => {
  if (!phone) return '';
  
  const trimmed = phone.trim();
  
  // If already in E.164 format, return as is
  if (trimmed.startsWith('+20')) {
    return trimmed;
  }
  
  // If starts with 0, replace with +20
  if (trimmed.startsWith('0')) {
    return '+20' + trimmed.substring(1);
  }
  
  // If starts with 1 (without country code), add +20
  if (/^1[0125][0-9]{8}$/.test(trimmed)) {
    return '+20' + trimmed;
  }
  
  return trimmed;
};

/**
 * Validate Egyptian phone number
 */
const validatePhone = (phone: string): boolean => {
  if (!phone) return false;
  return EGYPTIAN_PHONE_PATTERN.test(phone.trim());
};

/**
 * Format phone for display (show local format: 01XXXXXXXXX)
 */
const formatForDisplay = (phone: string): string => {
  if (!phone) return '';
  
  if (phone.startsWith('+20')) {
    return '0' + phone.substring(3);
  }
  
  return phone;
};

export const EgyptianPhoneInput: React.FC<EgyptianPhoneInputProps> = ({
  value = '',
  onChange,
  onBlur,
  error,
  label,
  required = false,
  className,
  id = 'egyptian-phone',
  placeholder = '01012345678',
  disabled = false,
}) => {
  const [localValue, setLocalValue] = useState(formatForDisplay(value));
  const [validationError, setValidationError] = useState<string | undefined>(error);
  const [isFocused, setIsFocused] = useState(false);

  // Update local value when external value changes
  useEffect(() => {
    setLocalValue(formatForDisplay(value));
  }, [value]);

  // Sync external error prop
  useEffect(() => {
    setValidationError(error);
  }, [error]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let inputValue = e.target.value;

    // Remove any non-numeric characters except leading 0
    inputValue = inputValue.replace(/[^\d]/g, '');

    // Prevent typing if it doesn't start with 0 or 1
    if (inputValue.length > 0 && !inputValue.startsWith('0') && !inputValue.startsWith('1')) {
      return;
    }

    // Limit to 11 digits (01XXXXXXXXX)
    if (inputValue.length > 11) {
      inputValue = inputValue.substring(0, 11);
    }

    // If starts with 0, ensure second digit is 1
    if (inputValue.length >= 2 && inputValue.startsWith('0') && inputValue[1] !== '1') {
      return;
    }

    // If starts with 01, ensure third digit is 0, 1, 2, or 5
    if (inputValue.length >= 3 && inputValue.startsWith('01')) {
      const thirdDigit = inputValue[2];
      if (!['0', '1', '2', '5'].includes(thirdDigit)) {
        return;
      }
    }

    setLocalValue(inputValue);
    setValidationError(undefined);

    // Normalize and send to parent
    const normalized = normalizePhone(inputValue);
    onChange(normalized);
  };

  const handleBlur = () => {
    setIsFocused(false);
    
    if (localValue) {
      const normalized = normalizePhone(localValue);
      const isValid = validatePhone(normalized);
      
      if (!isValid) {
        setValidationError('Only Egyptian phone numbers are supported.');
      } else {
        setValidationError(undefined);
        // Ensure normalized value is sent
        onChange(normalized);
      }
    } else if (required) {
      setValidationError('Phone number is required.');
    } else {
      setValidationError(undefined);
    }
    
    onBlur?.();
  };

  const handleFocus = () => {
    setIsFocused(true);
    setValidationError(undefined);
  };

  const displayError = validationError || error;

  return (
    <div className={cn('space-y-2', className)}>
      {label && (
        <Label htmlFor={id} className={displayError ? 'text-destructive' : ''}>
          {label} {required && <span className="text-destructive">*</span>}
        </Label>
      )}
      <div className="relative">
        <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none z-10">
          <span className="text-lg leading-none" role="img" aria-label="Egypt">🇪🇬</span>
          <span className="text-sm font-medium text-muted-foreground">+20</span>
        </div>
        <Input
          id={id}
          type="tel"
          value={localValue}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={handleFocus}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={cn(
            'pl-20',
            displayError && 'border-destructive focus-visible:ring-destructive'
          )}
          aria-invalid={!!displayError}
          aria-describedby={displayError ? `${id}-error` : undefined}
        />
      </div>
      {displayError && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {displayError}
        </p>
      )}
      {!displayError && !isFocused && localValue && (
        <p className="text-xs text-muted-foreground">
          Format: 010, 011, 012, or 015 followed by 8 digits
        </p>
      )}
    </div>
  );
};

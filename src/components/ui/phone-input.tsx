import React, { useEffect, useRef, useState } from 'react';
import intlTelInput from 'intl-tel-input';
import type intlTelInputUtils from 'intl-tel-input/build/js/utils';
import 'intl-tel-input/build/css/intlTelInput.css';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export interface PhoneInputProps {
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  label?: string;
  required?: boolean;
  defaultCountry?: string;
  className?: string;
  id?: string;
  placeholder?: string;
  autoDetectCountry?: boolean;
}

export const PhoneInput: React.FC<PhoneInputProps> = ({
  value,
  onChange,
  onBlur,
  error,
  label,
  required,
  defaultCountry = 'eg',
  className,
  id,
  placeholder,
  autoDetectCountry = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const itiRef = useRef<intlTelInput.Plugin | null>(null);
  const [validationError, setValidationError] = useState<string | undefined>(error);

  // Initialize intl-tel-input
  useEffect(() => {
    if (inputRef.current && !itiRef.current) {
      const options: intlTelInput.Options = {
        utilsScript: 'https://cdn.jsdelivr.net/npm/intl-tel-input@25.0.0/build/js/utils.js',
        preferredCountries: ['eg', 'us', 'gb'],
        separateDialCode: true,
        nationalMode: false,
        formatOnDisplay: true,
        allowDropdown: true,
        autoPlaceholder: 'polite',
      };

      if (autoDetectCountry) {
        options.initialCountry = 'auto';
        options.geoIpLookup = async (callback) => {
          try {
            const response = await fetch('https://ipapi.co/json/');
            const data = await response.json();
            callback(data.country_code?.toLowerCase() || defaultCountry);
          } catch (error) {
            console.error('Error detecting country:', error);
            callback(defaultCountry);
          }
        };
      } else {
        options.initialCountry = defaultCountry;
      }

      itiRef.current = intlTelInput(inputRef.current, options);

      // Initialize with existing value if provided
      if (value && itiRef.current) {
        itiRef.current.setNumber(value);
      }

      // Handle input changes
      const handleInput = () => {
        if (itiRef.current && inputRef.current) {
          try {
            // getNumber accepts a string format ('E164', 'INTERNATIONAL', 'NATIONAL', 'RFC3966')
            const number = itiRef.current.getNumber('E164');
            onChange(number || '');
            // Clear validation error on input
            setValidationError(undefined);
          } catch (error) {
            // If getNumber fails, still update with current input value
            onChange(inputRef.current.value || '');
          }
        }
      };

      // Handle blur validation
      const handleBlur = () => {
        if (itiRef.current && inputRef.current) {
          const inputValue = inputRef.current.value.trim();
          
          // Only validate if there's a value
          if (inputValue) {
            try {
              const isValid = itiRef.current.isValidNumber();
              if (!isValid) {
                const errorCode = itiRef.current.getValidationError();
                // Error codes: 0 = no error, 1 = invalid country, 2 = too short, 3 = too long, 4 = invalid number
                if (errorCode !== 0) {
                  setValidationError('Please enter a valid phone number.');
                } else {
                  setValidationError(undefined);
                }
              } else {
                setValidationError(undefined);
              }
            } catch (error) {
              // If validation fails, don't show error (might be a utils loading issue)
              setValidationError(undefined);
            }
          } else {
            // Empty input - clear error
            setValidationError(undefined);
          }
          
          // Always call handleInput to update the number format
          handleInput();
          onBlur?.();
        }
      };

      inputRef.current.addEventListener('input', handleInput);
      inputRef.current.addEventListener('blur', handleBlur);

      return () => {
        if (inputRef.current) {
          inputRef.current.removeEventListener('input', handleInput);
          inputRef.current.removeEventListener('blur', handleBlur);
        }
        if (itiRef.current) {
          itiRef.current.destroy();
          itiRef.current = null;
        }
      };
    }
  }, [defaultCountry, autoDetectCountry]); // Only re-run if defaultCountry or autoDetectCountry changes

  // Update when value changes externally (e.g., from form reset or prefill)
  useEffect(() => {
    if (value !== undefined && itiRef.current && inputRef.current) {
      try {
        // Compare current number in E164 format with new value
        const currentNumber = itiRef.current.getNumber('E164');
        if (currentNumber !== value) {
          itiRef.current.setNumber(value || '');
        }
      } catch (e) {
        // If setting number fails, try to set it anyway
        if (value) {
          try {
            itiRef.current.setNumber(value);
          } catch (err) {
            console.error('Error setting phone number:', err);
          }
        } else {
          // Clear the input if value is empty
          if (inputRef.current) {
            inputRef.current.value = '';
          }
        }
      }
    }
  }, [value]);

  // Sync external error prop
  useEffect(() => {
    setValidationError(error);
  }, [error]);


  const displayError = validationError || error;

  return (
    <div className={cn('space-y-2', className)}>
      {label && (
        <Label htmlFor={id} className={displayError ? 'text-destructive' : ''}>
          {label} {required && '*'}
        </Label>
      )}
      <div className="relative">
        <Input
          ref={inputRef}
          id={id}
          type="tel"
          placeholder={placeholder}
          className={cn(
            displayError && 'border-destructive focus-visible:ring-destructive'
            // Note: padding-left is handled by CSS (.iti--separate-dial-code input)
            // to ensure proper spacing for flag + dial code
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
    </div>
  );
};

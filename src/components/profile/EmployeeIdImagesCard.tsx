/**
 * Self-service national-ID card upload — front and back.
 *
 * Used on `/me` (and admin/manager `/admin/me`, `/manager/me`) so every
 * employee can add or replace their own ID photos without HR doing it.
 * Uploads go through `/auth/profile/id-image`, not the admin employee
 * endpoints.
 */

import { toast } from 'sonner';

import { ClickableImageInput } from '@/components/common/ClickableImageInput';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { LaravelApiError, apiErrorMessage } from '@/integrations/laravel/client';
import { useDeleteMyIdImage, useUploadMyIdImage } from '@/hooks/useProfile';
import type { ProfileIdImageSide } from '@/services/profileGateway';
import type { Employee } from '@/types/employee';

const SIDES: ProfileIdImageSide[] = ['front', 'back'];

interface EmployeeIdImagesCardProps {
  employee: Employee;
}

export function EmployeeIdImagesCard({ employee }: EmployeeIdImagesCardProps) {
  const uploadIdImage = useUploadMyIdImage();
  const deleteIdImage = useDeleteMyIdImage();

  const urls: Record<ProfileIdImageSide, string | null> = {
    front: employee.id_front_url,
    back: employee.id_back_url,
  };

  async function handleUpload(side: ProfileIdImageSide, file: File) {
    try {
      await uploadIdImage.mutateAsync({ side, file });
      toast.success(`ID ${side} updated.`);
    } catch (err) {
      toast.error(
        err instanceof LaravelApiError && isImageValidationError(err)
          ? 'Use a JPG, PNG, or WebP under 4 MB.'
          : apiErrorMessage(err, 'Could not upload the ID image.'),
      );
      throw err;
    }
  }

  async function handleDelete(side: ProfileIdImageSide) {
    try {
      await deleteIdImage.mutateAsync(side);
      toast.success(`ID ${side} removed.`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not remove the ID image.'));
      throw err;
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">National ID</CardTitle>
        <CardDescription>
          Upload clear photos of the front and back of your national ID card. JPG, PNG or WebP · up
          to 4&nbsp;MB each.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-6">
          {SIDES.map((side) => {
            const url = urls[side];
            return (
              <div key={side} className="flex flex-col items-center gap-1.5">
                <ClickableImageInput
                  value={url}
                  onUpload={(file) => handleUpload(side, file)}
                  onRemove={url ? () => handleDelete(side) : undefined}
                  shape="square"
                  className="h-24 w-40"
                  label={`Upload ID ${side}`}
                  fallback={
                    <span className="text-xs text-muted-foreground">ID {side}</span>
                  }
                />
                <span className="text-xs capitalize text-muted-foreground">{side}</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function isImageValidationError(err: LaravelApiError): boolean {
  return (
    err.status === 422 &&
    !!err.details &&
    typeof err.details === 'object' &&
    'image' in (err.details as Record<string, unknown>)
  );
}

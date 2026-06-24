import { useState, useRef, useCallback } from 'react';
/**
 * PR #9: Migrated to Laravel API - Supabase calls removed.
 * 
 * File upload functionality uses POST /api/v1/upload endpoint in Laravel backend.
 */
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Upload, X, Loader2, ImagePlus, GripVertical } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

// Image compression utility
async function compressImage(file: File, maxWidth = 1200, quality = 0.85): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    img.onload = () => {
      let { width, height } = img;
      
      // Only resize if larger than maxWidth
      if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
      }

      canvas.width = width;
      canvas.height = height;

      if (!ctx) {
        resolve(file);
        return;
      }

      // Use high-quality image rendering
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const compressedFile = new File([blob], file.name, {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });
            // Only use compressed version if it's smaller
            resolve(compressedFile.size < file.size ? compressedFile : file);
          } else {
            resolve(file);
          }
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(file);
  });
}

interface ImageUploadProps {
  bucket: string;
  folder: string;
  value?: string;
  onChange: (url: string | null) => void;
  onFileChange?: (file: File | null) => void; // Optional: callback to get the file object
  className?: string;
  aspectRatio?: 'square' | 'video' | 'banner';
  placeholder?: string;
}

export function ImageUpload({
  bucket,
  folder,
  value,
  onChange,
  onFileChange,
  className,
  aspectRatio = 'video',
  placeholder = 'Upload image',
}: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const aspectClasses = {
    square: 'aspect-square',
    video: 'aspect-video',
    banner: 'aspect-[3/1]',
  };

  const processAndUpload = async (file: File) => {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Invalid file type',
        description: 'Please upload an image file.',
        variant: 'destructive',
      });
      return;
    }

    // Validate file size (max 10MB before compression)
    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: 'Please upload an image smaller than 10MB.',
        variant: 'destructive',
      });
      return;
    }

    // Notify parent component about the file (before upload)
    if (onFileChange) {
      onFileChange(file);
    }

    setUploading(true);
    try {
      // Compress image
      const compressedFile = await compressImage(file);
      
      const fileExt = 'jpg'; // Always save as jpg after compression
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const filePath = `${folder}/${fileName}`;

      // PR #9: Use Laravel file upload endpoint
      const formData = new FormData();
      formData.append('file', compressedFile);
      formData.append('bucket', bucket);
      formData.append('folder', folder);

      // Get base URL and access token for authenticated request
      const baseUrl = import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1';
      const { getAccessToken } = await import('@/services/authService');
      const accessToken = getAccessToken();

      const headers: Record<string, string> = {
        'Accept': 'application/json',
      };
      
      if (accessToken) {
        headers['Authorization'] = `Bearer ${accessToken}`;
      }

      const response = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Upload failed' } }));
        throw new Error(errorData.error?.message || `Upload failed with status ${response.status}`);
      }

      const result = await response.json();
      
      if (!result.success || !result.data?.url) {
        throw new Error(result.error?.message || 'Upload failed: Invalid response format');
      }

      const uploadedUrl = result.data.url;
      onChange(uploadedUrl);
      
      const savedBytes = file.size - compressedFile.size;
      const savedPercent = Math.round((savedBytes / file.size) * 100);
      
      toast({
        title: 'Image uploaded',
        description: savedBytes > 0 
          ? `Compressed by ${savedPercent}% (saved ${(savedBytes / 1024).toFixed(0)}KB)`
          : 'Your image has been uploaded successfully.',
      });
    } catch (error) {
      console.error('Upload error:', error);
      if (onFileChange) {
        onFileChange(null); // Clear file on error
      }
      toast({
        title: 'Upload failed',
        description: 'Failed to upload image. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await processAndUpload(file);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processAndUpload(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleRemove = () => {
    onChange(null);
    if (onFileChange) {
      onFileChange(null);
    }
  };

  return (
    <div className={cn('relative', className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleUpload}
        className="hidden"
        disabled={uploading}
      />

      {value ? (
        <div className={cn('relative rounded-lg overflow-hidden border border-border', aspectClasses[aspectRatio])}>
          <img
            src={value}
            alt="Uploaded"
            className="w-full h-full object-cover"
          />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute top-2 right-2 h-8 w-8"
            onClick={handleRemove}
            disabled={uploading}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          disabled={uploading}
          className={cn(
            'w-full rounded-lg border-2 border-dashed bg-muted/50',
            'flex flex-col items-center justify-center gap-2 p-6',
            'hover:border-primary/50 hover:bg-muted transition-colors',
            'disabled:opacity-50 disabled:cursor-not-allowed',
            isDragOver ? 'border-primary bg-primary/10' : 'border-border',
            aspectClasses[aspectRatio]
          )}
        >
          {uploading ? (
            <Loader2 className="h-8 w-8 text-muted-foreground animate-spin" />
          ) : (
            <ImagePlus className="h-8 w-8 text-muted-foreground" />
          )}
          <span className="text-sm text-muted-foreground">
            {uploading ? 'Compressing & uploading...' : placeholder}
          </span>
          <span className="text-xs text-muted-foreground">
            Drop image here or click to browse
          </span>
        </button>
      )}
    </div>
  );
}

interface GalleryUploadProps {
  bucket: string;
  folder: string;
  values: string[];
  onChange: (urls: string[]) => void;
  maxImages?: number;
  className?: string;
}

export function GalleryUpload({
  bucket,
  folder,
  values,
  onChange,
  maxImages = 4,
  className,
}: GalleryUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await processFiles(Array.from(files));
  };

  const processFiles = async (files: File[]) => {
    const remainingSlots = maxImages - values.length;
    if (remainingSlots <= 0) {
      toast({
        title: 'Maximum images reached',
        description: `You can only upload up to ${maxImages} images.`,
        variant: 'destructive',
      });
      return;
    }

    const filesToUpload = files.slice(0, remainingSlots);

    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      let totalSaved = 0;
      let totalOriginal = 0;

      for (const file of filesToUpload) {
        if (!file.type.startsWith('image/')) continue;
        if (file.size > 10 * 1024 * 1024) continue;

        totalOriginal += file.size;
        
        // Compress image
        const compressedFile = await compressImage(file, 1080, 0.85);
        totalSaved += file.size - compressedFile.size;

        const fileExt = 'jpg';
        const fileName = `${crypto.randomUUID()}.${fileExt}`;
        const filePath = `${folder}/${fileName}`;

        // PR #9: Use Laravel file upload endpoint
        const formData = new FormData();
        formData.append('file', compressedFile);
        formData.append('bucket', bucket);
        formData.append('folder', folder);

        // Get base URL and access token for authenticated request
        const baseUrl = import.meta.env.VITE_LARAVEL_API_BASE_URL || 'http://localhost:8000/api/v1';
        const { getAccessToken } = await import('@/services/authService');
        const accessToken = getAccessToken();

        const headers: Record<string, string> = {
          'Accept': 'application/json',
        };
        
        if (accessToken) {
          headers['Authorization'] = `Bearer ${accessToken}`;
        }

        const response = await fetch(`${baseUrl}/upload`, {
          method: 'POST',
          headers,
          body: formData,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: { message: 'Upload failed' } }));
          throw new Error(errorData.error?.message || `Upload failed with status ${response.status}`);
        }

        const result = await response.json();
        
        if (!result.success || !result.data?.url) {
          throw new Error(result.error?.message || 'Upload failed: Invalid response format');
        }

        uploadedUrls.push(result.data.url);
      }

      onChange([...values, ...uploadedUrls]);
      
      const savedPercent = totalOriginal > 0 ? Math.round((totalSaved / totalOriginal) * 100) : 0;
      
      toast({
        title: 'Images uploaded',
        description: totalSaved > 0
          ? `${uploadedUrls.length} image(s) uploaded. Compressed by ${savedPercent}% total.`
          : `${uploadedUrls.length} image(s) uploaded successfully.`,
      });
    } catch (error) {
      console.error('Upload error:', error);
      toast({
        title: 'Upload failed',
        description: 'Failed to upload some images. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    
    // Check if it's a file drop or reorder drop
    if (e.dataTransfer.files.length > 0) {
      await processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleRemove = (index: number) => {
    const newValues = values.filter((_, i) => i !== index);
    onChange(newValues);
  };

  // Drag and drop reordering
  const handleItemDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleItemDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleItemDragEnd = () => {
    if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
      const newValues = [...values];
      const [removed] = newValues.splice(draggedIndex, 1);
      newValues.splice(dragOverIndex, 0, removed);
      onChange(newValues);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleItemDragLeave = () => {
    setDragOverIndex(null);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleUpload}
        className="hidden"
        disabled={uploading}
      />

      <div 
        className={cn(
          "grid grid-cols-2 sm:grid-cols-3 gap-2 p-2 rounded-lg border-2 border-dashed transition-colors min-h-[100px]",
          isDragOver ? "border-primary bg-primary/10" : "border-transparent"
        )}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {values.map((url, index) => (
          <div 
            key={url} 
            draggable
            onDragStart={(e) => handleItemDragStart(e, index)}
            onDragOver={(e) => handleItemDragOver(e, index)}
            onDragEnd={handleItemDragEnd}
            onDragLeave={handleItemDragLeave}
            className={cn(
              "relative aspect-square rounded-lg overflow-hidden border border-border group cursor-grab active:cursor-grabbing transition-all",
              draggedIndex === index && "opacity-50 scale-95",
              dragOverIndex === index && "ring-2 ring-primary ring-offset-2"
            )}
          >
            <img
              src={url}
              alt={`Gallery ${index + 1}`}
              className="w-full h-full object-cover pointer-events-none"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
            <div className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="bg-background/80 rounded p-1">
                <GripVertical className="h-4 w-4 text-foreground" />
              </div>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={() => handleRemove(index)}
              disabled={uploading}
            >
              <X className="h-3 w-3" />
            </Button>
            <div className="absolute bottom-1 left-1 bg-background/80 rounded px-1.5 py-0.5 text-xs font-medium">
              {index + 1}
            </div>
          </div>
        ))}

        {values.length < maxImages && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={cn(
              'aspect-square rounded-lg border-2 border-dashed border-border bg-muted/50',
              'flex flex-col items-center justify-center gap-1',
              'hover:border-primary/50 hover:bg-muted transition-colors',
              'disabled:opacity-50 disabled:cursor-not-allowed'
            )}
          >
            {uploading ? (
              <Loader2 className="h-5 w-5 text-muted-foreground animate-spin" />
            ) : (
              <>
                <Upload className="h-5 w-5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Add</span>
              </>
            )}
          </button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {values.length}/{maxImages} images • Drag to reorder • Auto-compressed • Max 10MB each
      </p>
    </div>
  );
}

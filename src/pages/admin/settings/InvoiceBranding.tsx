/**
 * Admin → Settings → Invoice Branding
 *
 * Singleton settings: signature block + footer text + optional logo.
 * Each new invoice copies these into a snapshot at create time, so
 * historical PDFs reproduce exactly even after settings change.
 */

import { useEffect, useRef, useState } from 'react';
import { Loader2, Upload, Trash2, Save } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useInvoiceBranding,
  useUpdateInvoiceBranding,
  useUploadBrandingLogo,
  useDeleteBrandingLogo,
  useUploadFooterLogo,
  useDeleteFooterLogo,
} from '@/hooks/useInvoiceBranding';

export default function InvoiceBrandingSettingsPage() {
  const branding = useInvoiceBranding();
  const update = useUpdateInvoiceBranding();
  const uploadLogo = useUploadBrandingLogo();
  const deleteLogo = useDeleteBrandingLogo();
  const uploadFooterLogo = useUploadFooterLogo();
  const deleteFooterLogo = useDeleteFooterLogo();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const footerFileInputRef = useRef<HTMLInputElement | null>(null);

  const [signature, setSignature] = useState('');
  const [footer, setFooter] = useState('');

  useEffect(() => {
    if (branding.data) {
      setSignature(branding.data.signature_html ?? '');
      setFooter(branding.data.footer_html ?? '');
    }
  }, [branding.data]);

  const onPickLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadLogo.mutate(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onPickFooterLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFooterLogo.mutate(file);
    }
    if (footerFileInputRef.current) footerFileInputRef.current.value = '';
  };

  const save = () => {
    update.mutate({ signature_html: signature, footer_html: footer });
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-4 md:p-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-bold">Invoice Branding</h1>
          <p className="text-muted-foreground">
            Defaults applied to every new invoice. Each invoice still snapshots these values, so
            edits here only affect future invoices.
          </p>
        </div>

        {branding.isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Logo</CardTitle>
                <CardDescription>Printed top-left of each invoice PDF.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {branding.data?.logo_url ? (
                  <div className="flex items-center gap-4">
                    <img
                      src={branding.data.logo_url}
                      alt="Invoice logo"
                      className="h-20 max-w-[280px] object-contain rounded border bg-white p-2"
                    />
                    <div className="flex flex-col gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadLogo.isPending}
                      >
                        {uploadLogo.isPending ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4 mr-1.5" />
                        )}
                        Replace
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => deleteLogo.mutate()}
                        disabled={deleteLogo.isPending}
                      >
                        {deleteLogo.isPending ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 mr-1.5" />
                        )}
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadLogo.isPending}
                  >
                    {uploadLogo.isPending ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4 mr-1.5" />
                    )}
                    Upload logo
                  </Button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onPickLogo}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Footer logo</CardTitle>
                <CardDescription>
                  Printed on the right side of the dark navy footer band on every page. Use a
                  white version of the mark.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {branding.data?.footer_logo_url ? (
                  <div className="flex items-center gap-4">
                    <img
                      src={branding.data.footer_logo_url}
                      alt="Footer logo"
                      className="h-16 max-w-[180px] object-contain rounded border bg-[#34465c] p-2"
                    />
                    <div className="flex flex-col gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => footerFileInputRef.current?.click()}
                        disabled={uploadFooterLogo.isPending}
                      >
                        {uploadFooterLogo.isPending ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4 mr-1.5" />
                        )}
                        Replace
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => deleteFooterLogo.mutate()}
                        disabled={deleteFooterLogo.isPending}
                      >
                        {deleteFooterLogo.isPending ? (
                          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 mr-1.5" />
                        )}
                        Remove
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => footerFileInputRef.current?.click()}
                    disabled={uploadFooterLogo.isPending}
                  >
                    {uploadFooterLogo.isPending ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4 mr-1.5" />
                    )}
                    Upload footer logo
                  </Button>
                )}
                <input
                  ref={footerFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onPickFooterLogo}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Signature block</CardTitle>
                <CardDescription>
                  Printed below the bank details. One line per row.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="brand_signature" className="sr-only">
                  Signature
                </Label>
                <Textarea
                  id="brand_signature"
                  rows={6}
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  placeholder={
                    'For Rigid Engineering Consultants\nMohamed Ragab\nOperations Director\nRigid Engineering Consultants'
                  }
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Footer</CardTitle>
                <CardDescription>
                  Printed in the navy footer band at the bottom of each PDF page.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="brand_footer" className="sr-only">
                  Footer
                </Label>
                <Textarea
                  id="brand_footer"
                  rows={6}
                  value={footer}
                  onChange={(e) => setFooter(e.target.value)}
                  placeholder={
                    'Mail: info@rigid-consultants.com\nWebsite: www.rigid-consultants.com\nTel/Fax: (+202) 37040190\nMobile: (+2) 01006044667\nAddress: 27 Mabossen Residence - Giza'
                  }
                />
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={save} disabled={update.isPending}>
                {update.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-1.5" />
                )}
                Save
              </Button>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

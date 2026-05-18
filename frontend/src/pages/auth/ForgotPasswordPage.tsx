import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { authApi } from '@/api/auth'

const schema = z.object({ email: z.string().email() })
type FormValues = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isSubmitSuccessful },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = async (data: FormValues) => {
    try {
      await authApi.forgotPassword(data.email)
      toast.success(t('auth.resetLinkSent'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-cover bg-center p-4"
      style={{ backgroundImage: 'url(/branding/bg3.jpg)' }}
    >
      <div className="absolute inset-0 bg-black/50" />
      <Card className="relative z-10 w-full max-w-md">
        <CardHeader className="items-center gap-4 pb-2">
          <img src="/branding/logo.png" alt="BIS FutureSkill" className="h-16 object-contain" />
          <CardTitle className="text-xl">{t('auth.forgotPassword')}</CardTitle>
        </CardHeader>
        <CardContent>
          {isSubmitSuccessful ? (
            <p className="text-center text-sm text-muted-foreground">{t('auth.resetLinkSent')}</p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="email">{t('auth.email')}</Label>
                <Input id="email" type="email" dir="ltr" {...register('email')} />
                {errors.email && (
                  <p className="text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? t('common.loading') : t('auth.sendResetLink')}
              </Button>
            </form>
          )}
          <div className="mt-4 text-center">
            <Link to="/login" className="text-sm text-primary hover:underline">
              {t('auth.login')}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

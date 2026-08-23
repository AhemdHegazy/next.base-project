<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GmailOAuthService
{
    /**
     * Refresh access token using refresh token
     *
     * @return string|null
     */
    private function refreshAccessToken(): ?string
    {
        try {
            $clientId = config('services.gmail.client_id');
            $clientSecret = config('services.gmail.client_secret');
            $refreshToken = config('services.gmail.refresh_token');

            if (!$clientId || !$clientSecret || !$refreshToken) {
                Log::error('Gmail OAuth credentials not fully configured for token refresh');
                return null;
            }

            $response = Http::asForm()->post('https://oauth2.googleapis.com/token', [
                'client_id' => $clientId,
                'client_secret' => $clientSecret,
                'refresh_token' => $refreshToken,
                'grant_type' => 'refresh_token',
            ]);

            if ($response->successful()) {
                $data = $response->json();
                $accessToken = $data['access_token'] ?? null;
                
                if ($accessToken) {
                    Log::info('Gmail access token refreshed successfully');
                    return $accessToken;
                }
            }

            Log::error('Failed to refresh Gmail access token', [
                'response' => $response->body(),
            ]);

            return null;
        } catch (\Exception $e) {
            Log::error('Exception while refreshing Gmail access token: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Get valid access token (refresh if needed)
     *
     * @return string|null
     */
    private function getValidAccessToken(): ?string
    {
        $accessToken = config('services.gmail.access_token');
        
        // Try to refresh if no token or if token might be expired
        // For simplicity, we'll always try to refresh to get a fresh token
        $refreshedToken = $this->refreshAccessToken();
        
        return $refreshedToken ?: $accessToken;
    }

    /**
     * Send email using Gmail API
     *
     * @param string $to
     * @param string $subject
     * @param string $body
     * @param string|null $fromEmail
     * @return bool
     */
    public function sendEmail(string $to, string $subject, string $body, ?string $fromEmail = null): bool
    {
        try {
            $accessToken = $this->getValidAccessToken();

            if (!$accessToken) {
                Log::error('No valid Gmail access token available');
                return false;
            }

            $senderEmail = $fromEmail ?: config('services.gmail.sender_email') ?: config('mail.from.address');

            // Create email message in RFC 2822 format
            $message = $this->createMessage($senderEmail, $to, $subject, $body);
            
            // Encode message in base64url format (RFC 4648 §5)
            $rawMessage = rtrim(strtr(base64_encode($message), '+/', '-_'), '=');

            // Send via Gmail API
            $response = Http::withToken($accessToken)
                ->post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', [
                    'raw' => $rawMessage,
                ]);

            if ($response->successful()) {
                $data = $response->json();
                Log::info('Email sent via Gmail API', [
                    'to' => $to,
                    'message_id' => $data['id'] ?? 'unknown',
                ]);
                return true;
            }

            // If token expired, try refreshing once
            if ($response->status() === 401) {
                Log::warning('Gmail API returned 401, attempting token refresh');
                $newToken = $this->refreshAccessToken();
                
                if ($newToken) {
                    $response = Http::withToken($newToken)
                        ->post('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', [
                            'raw' => $rawMessage,
                        ]);

                    if ($response->successful()) {
                        Log::info('Email sent via Gmail API after token refresh', [
                            'to' => $to,
                        ]);
                        return true;
                    }
                }
            }

            Log::error('Failed to send email via Gmail API', [
                'to' => $to,
                'status' => $response->status(),
                'response' => $response->body(),
            ]);

            return false;
        } catch (\Exception $e) {
            Log::error('Exception while sending email via Gmail API', [
                'to' => $to,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return false;
        }
    }

    /**
     * Create RFC 2822 formatted email message
     *
     * @param string $from
     * @param string $to
     * @param string $subject
     * @param string $body
     * @return string
     */
    private function createMessage(string $from, string $to, string $subject, string $body): string
    {
        $message = "MIME-Version: 1.0\r\n";
        $message .= "From: " . (config('mail.from.name') ? config('mail.from.name') . ' ' : '') . "<{$from}>\r\n";
        $message .= "To: <{$to}>\r\n";
        $message .= "Subject: =?UTF-8?B?" . base64_encode($subject) . "?=\r\n";
        $message .= "Content-Type: text/html; charset=UTF-8\r\n";
        $message .= "Content-Transfer-Encoding: quoted-printable\r\n";
        $message .= "\r\n";
        $message .= $body;

        return $message;
    }
}

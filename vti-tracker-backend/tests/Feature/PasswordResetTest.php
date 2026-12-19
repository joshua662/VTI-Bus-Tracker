<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_generated_password_activates_on_login_and_unused_password_expires(): void
    {
        $transport = Mail::mailer('array')->getSymfonyTransport();
        $user = User::factory()->create(['username' => 'reset-test']);
        $response = $this->postJson('/api/forgot-password', ['email' => $user->email])->assertOk();
        $this->postJson('/api/forgot-password', ['email' => 'unknown@example.com'])
            ->assertOk()->assertExactJson($response->json());
        $this->assertCount(1, $transport->messages());
        $readPassword = function () use ($transport, $user) {
            $mail = $transport->messages()->last()->getOriginalMessage();
            $this->assertSame($user->email, $mail->getTo()[0]->getAddress());
            $this->assertStringNotContainsString('reset-password', $mail->getHtmlBody());
            $this->assertSame(1, preg_match('/>([a-zA-Z0-9]{20})<\/p>/', $mail->getHtmlBody(), $matches));

            return $matches[1];
        };
        $login = fn ($password) => $this->postJson('/api/admin/login', [
            'username' => $user->email, 'password' => $password,
        ]);
        $new = $readPassword();
        $login('password')->assertOk();
        $login($new)->assertOk();
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $user->email]);
        $login('password')->assertUnauthorized();
        $this->postJson('/api/forgot-password', ['email' => $user->email])->assertOk();
        $unused = $readPassword();
        $this->travel(61)->minutes();
        $login($unused)->assertUnauthorized();
        $login($new)->assertOk();
    }
}

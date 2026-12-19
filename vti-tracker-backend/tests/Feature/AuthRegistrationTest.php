<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AuthRegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_and_receive_credentials_email(): void
    {
        config(['app.frontend_url' => 'https://tracker.test/']);

        $response = $this->postJson('/api/register', [
            'first_name' => 'Joshua',
            'middle_name' => 'A',
            'last_name' => 'Cruz',
            'gender' => 'Male',
            'birth_date' => '2000-01-15',
            'email' => 'joshua@example.test',
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Registration complete. Credentials were sent to the registered email.')
            ->assertJsonPath('user.email', 'joshua@example.test')
            ->assertJsonPath('user.username', 'joshua.cruz');

        $this->assertDatabaseHas('users', [
            'email' => 'joshua@example.test',
            'username' => 'joshua.cruz',
            'first_name' => 'Joshua',
            'last_name' => 'Cruz',
        ]);

        $messages = Mail::mailer()->getSymfonyTransport()->messages();
        $this->assertCount(1, $messages);
        $email = $messages->first()->getOriginalMessage();
        $this->assertSame('joshua@example.test', $email->getTo()[0]->getAddress());
        $html = $email->getHtmlBody();
        $this->assertStringContainsString('https://tracker.test/login', $html);
        $this->assertStringContainsString('joshua.cruz', $html);
        $this->assertSame(1, preg_match('/Password:<\/strong> ([a-zA-Z0-9]{12})</', $html, $matches));
        $sentPassword = $matches[1];

        $loginResponse = $this->postJson('/api/login', [
            'username' => 'joshua.cruz',
            'password' => $sentPassword,
        ]);

        $loginResponse->assertOk()
            ->assertJsonPath('user.username', 'joshua.cruz')
            ->assertJsonPath('user.email', 'joshua@example.test');

        $badLogin = $this->postJson('/api/login', [
            'username' => 'joshua.cruz',
            'password' => 'wrong-password',
        ]);

        $badLogin->assertUnauthorized();
    }

    public function test_cancelled_mail_rolls_back_registration(): void
    {
        \Illuminate\Support\Facades\Event::listen(\Illuminate\Mail\Events\MessageSending::class, fn () => false);

        $this->assertRegistrationFails();
    }

    public function test_smtp_failure_rolls_back_registration_without_exposing_details(): void
    {
        $transport = \Mockery::mock(\Symfony\Component\Mailer\Transport\TransportInterface::class);
        $transport->shouldReceive('send')->once()->andThrow(
            new \Symfony\Component\Mailer\Exception\TransportException('Private SMTP error')
        );
        Mail::mailer()->setSymfonyTransport($transport);

        $this->assertRegistrationFails();
    }

    public function test_log_mailer_cannot_register_accounts(): void
    {
        config(['mail.default' => 'log']);

        $this->assertRegistrationFails();
    }

    private function assertRegistrationFails(): void
    {
        $this->postJson('/api/register', [
            'first_name' => 'Joshua',
            'last_name' => 'Cruz',
            'gender' => 'Male',
            'birth_date' => '2000-01-15',
            'email' => 'cancelled@example.test',
        ])->assertStatus(503)->assertDontSee('Private SMTP error');

        $this->assertDatabaseMissing('users', ['email' => 'cancelled@example.test']);
    }
}

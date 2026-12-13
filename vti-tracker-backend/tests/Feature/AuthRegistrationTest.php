<?php

namespace Tests\Feature;

use App\Mail\AccountCredentialsMail;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AuthRegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_and_receive_credentials_email(): void
    {
        Mail::fake();

        $response = $this->postJson('/api/register', [
            'first_name' => 'Joshua',
            'middle_name' => 'A',
            'last_name' => 'Cruz',
            'gender' => 'Male',
            'birth_date' => '2000-01-15',
            'email' => 'jshua8320@gmail.com',
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Registration complete. Credentials were sent to the registered email.')
            ->assertJsonPath('user.email', 'jshua8320@gmail.com')
            ->assertJsonPath('user.username', 'joshua.cruz');

        $this->assertDatabaseHas('users', [
            'email' => 'jshua8320@gmail.com',
            'username' => 'joshua.cruz',
            'first_name' => 'Joshua',
            'last_name' => 'Cruz',
        ]);

        $sentPassword = null;

        Mail::assertSent(AccountCredentialsMail::class, function (AccountCredentialsMail $mail) use (&$sentPassword) {
            $sentPassword = $mail->plainPassword;

            return $mail->hasTo('jshua8320@gmail.com')
                && $mail->username === 'joshua.cruz'
                && strlen($mail->plainPassword) === 12;
        });

        $this->assertNotNull($sentPassword);

        $loginResponse = $this->postJson('/api/login', [
            'username' => 'joshua.cruz',
            'password' => $sentPassword,
        ]);

        $loginResponse->assertOk()
            ->assertJsonPath('user.username', 'joshua.cruz')
            ->assertJsonPath('user.email', 'jshua8320@gmail.com');

        $badLogin = $this->postJson('/api/login', [
            'username' => 'joshua.cruz',
            'password' => 'wrong-password',
        ]);

        $badLogin->assertUnauthorized();
    }
}

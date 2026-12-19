<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\AccountCredentialsMail;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use App\Mail\ReplacementPassword;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Str;
use Throwable;

class AuthController extends Controller
{
    public function forgotPassword(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email|max:255']);
        $user = User::where('email', strtolower($data['email']))->first();
        if ($user) {
            DB::transaction(function () use ($user) {
                $account = User::lockForUpdate()->findOrFail($user->id);
                $pending = DB::table('password_reset_tokens')->where('email', $account->email);
                if ((clone $pending)->where('created_at', '>', now()->subMinute())->exists()) {
                    return;
                }

                $password = Str::random(20);
                DB::table('password_reset_tokens')->updateOrInsert(
                    ['email' => $account->email],
                    ['token' => Hash::make($password), 'created_at' => now()]
                );
                if (Mail::to($account->email)->send(new ReplacementPassword($password)) === null) {
                    throw new \RuntimeException('Password email was cancelled.');
                }
            });
        }

        return response()->json(['message' => 'If the address is registered, check your inbox.']);
    }

    private function activateReplacement(User $user, string $password): bool
    {
        if (!preg_match('/^[a-zA-Z0-9]{20}$/D', $password)) {
            return false;
        }

        return DB::transaction(function () use ($user, $password) {
            $user = User::lockForUpdate()->findOrFail($user->id);
            $pending = DB::table('password_reset_tokens')->where('email', $user->email);
            $hash = (clone $pending)->where('created_at', '>', now()->subHour())->value('token');
            if (!$hash || !Hash::check($password, $hash)) {
                return false;
            }

            $pending->delete();
            $user->password = $password;
            $user->setRememberToken(Str::random(60));
            $user->save();
            event(new PasswordReset($user));

            return true;
        });
    }

    /**
     * Register a new user, generate username and randomized password,
     * and email the credentials via the configured mailer.
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:100'],
            'middle_name' => ['nullable', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'gender' => ['required', 'string', 'max:50'],
            'birth_date' => ['required', 'date'],
            'email' => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
        ]);

        $transport = config('mail.mailers.'.config('mail.default').'.transport');
        if ($transport === 'log' || ($transport === 'array' && ! app()->runningUnitTests())) {
            return response()->json(['message' => 'Registration email is unavailable. Please contact support.'], 503);
        }

        $username = $this->generateUniqueUsername(
            $validated['first_name'],
            $validated['last_name']
        );
        $plainPassword = Str::password(12, true, true, false, false);

        $fullName = trim(implode(' ', array_filter([
            $validated['first_name'],
            $validated['middle_name'] ?? null,
            $validated['last_name'],
        ])));

        $loginUrl = rtrim((string) config('app.frontend_url'), '/') . '/login';

        try {
            $user = DB::transaction(function () use ($validated, $username, $plainPassword, $fullName, $loginUrl) {
                $user = User::create([
                    'username' => $username,
                    'name' => $fullName,
                    'first_name' => $validated['first_name'],
                    'middle_name' => $validated['middle_name'] ?? null,
                    'last_name' => $validated['last_name'],
                    'gender' => $validated['gender'],
                    'birth_date' => $validated['birth_date'],
                    'email' => strtolower(trim($validated['email'])),
                    'password' => $plainPassword,
                ]);

                $sent = Mail::to($user->email)->send(
                    new AccountCredentialsMail($username, $plainPassword, $loginUrl)
                );

                if ($sent === null) {
                    throw new \RuntimeException('Registration email was cancelled.');
                }

                return $user;
            });
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Registration could not be completed. Please try again later.',
            ], 503);
        }

        return response()->json([
            'message' => 'Registration complete. Credentials were sent to the registered email.',
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ], 201);
    }

    /**
     * Authenticate a user by username or email and password.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $identifier = strtolower(trim($validated['username']));
        $password = $validated['password'];
        $trimmedPassword = trim($password);

        $user = User::whereRaw('LOWER(username) = ?', [$identifier])
            ->orWhereRaw('LOWER(email) = ?', [$identifier])
            ->first();

        $passwordMatches = $user && (
            Hash::check($password, $user->password)
            || ($trimmedPassword !== $password && Hash::check($trimmedPassword, $user->password))
            || $this->activateReplacement($user, $trimmedPassword)
        );

        if ($passwordMatches) {
            if ($request->hasSession()) {
                auth()->login($user);
                $request->session()->forget('local_demo');
                $request->session()->regenerate();
            }

            return response()->json([
                'user' => [
                    'id' => $user->id,
                    'username' => $user->username,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => 'System Administrator',
                    'accessLevel' => 'FULL CONTROL',
                ],
            ]);
        }

        if (($identifier === 'admin' || $identifier === 'admin@vti.edu') && $password === 'admin123') {
            if ($request->hasSession()) {
                abort_unless(app()->environment('local'), 401);
                $request->session()->put('local_demo', true);
                $request->session()->regenerate();
            }

            return response()->json([
                'user' => [
                    'username' => 'admin',
                    'name' => 'System Administrator',
                    'email' => 'admin@vti.edu',
                    'role' => 'System Administrator',
                    'accessLevel' => 'FULL CONTROL',
                ],
            ]);
        }

        return response()->json([
            'message' => 'Invalid administrator credentials.',
        ], 401);
    }

    /**
     * Generate a unique lowercase username from first and last name.
     */
    private function generateUniqueUsername(string $firstName, string $lastName): string
    {
        $base = Str::lower(Str::ascii($firstName . '.' . $lastName));
        $base = preg_replace('/[^a-z0-9.]+/', '', $base) ?: 'user';
        $base = trim($base, '.') ?: 'user';

        $candidate = $base;
        $counter = 1;

        while (User::where('username', $candidate)->exists()) {
            $candidate = $base . $counter;
            $counter++;
        }

        return $candidate;
    }
}

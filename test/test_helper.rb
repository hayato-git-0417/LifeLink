ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"

module ActiveSupport
  class TestCase
    # 並列実行はしない。Windows + mysql2 ではスレッド並列で Segmentation fault になるため
    parallelize(workers: 1)

    # Setup all fixtures in test/fixtures/*.yml for all tests in alphabetical order.
    fixtures :all

    # Add more helper methods to be used by all tests here...

    # テスト用ユーザーを作る（email・ユーザーID は呼ぶたびに変える。ユーザーIDは 3〜20 文字の半角英数字と _ .）
    def create_user(**attrs)
      @user_seq = (@user_seq || 0) + 1
      token = SecureRandom.hex(4)
      User.create!({
        email: "user#{@user_seq}-#{token}@example.com",
        account_id: "user#{@user_seq}_#{token}",
        password: "password1",
        name: "ユーザー#{@user_seq}",
        gender: :male, height_cm: 170, weight_kg: 65, activity_level: :moderate,
        birthdate: Date.new(2000, 4, 1)
      }.merge(attrs))
    end
  end
end

module ActionDispatch
  class IntegrationTest
    # ログイン済みのヘッダー（access-token / client / uid）
    def auth_headers(user)
      user.create_new_auth_token
    end

    def json
      response.parsed_body
    end
  end
end

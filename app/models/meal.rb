class Meal < ApplicationRecord
  NUTRIENT_COLUMNS = %i[calories protein_g fat_g carbs_g].freeze
  PHOTO_MAX_MB = 10
  MAX_PHOTOS = 5

  belongs_to :user
  has_one_attached :photo
  has_many_attached :additional_photos
  has_many :meal_food_items, dependent: :destroy

  enum :meal_type, { breakfast: 0, lunch: 1, dinner: 2, snack: 3 }, validate: true
  # 今回は手入力だけ（spec.md 6章）なので既定は manual
  enum :input_method, { scan: 0, manual: 1 }, default: :manual, validate: true

  before_validation :fill_recorded_on

  validates :eaten_at, :recorded_on, presence: true
  validates :content, length: { maximum: 255 }
  validates(*NUTRIENT_COLUMNS, numericality: { greater_than_or_equal_to: 0 }, allow_nil: true)
  validate :photo_is_image
  validate :additional_photos_are_images
  validate :photo_count_within_limit
  validate :main_meal_once_per_day

  scope :on, ->(date) { where(recorded_on: date) }
  scope :between, ->(from, to) { where(recorded_on: from..to) }

  private

  # 集計日は食べた日（日本時間）。食べた時間を直したら集計日も合わせる
  def fill_recorded_on
    self.recorded_on = eaten_at.to_date if eaten_at.present?
  end

  def main_meal_once_per_day
    return if snack? || meal_type.blank? || recorded_on.blank? || user_id.blank?

    duplicates = self.class.where(user_id: user_id, recorded_on: recorded_on, meal_type: meal_type)
    duplicates = duplicates.where.not(id: id) if persisted?
    return unless duplicates.exists?

    label = I18n.t("game.meal_types.#{meal_type}", default: meal_type)
    errors.add(:base, "#{label}は1日1回まで登録できます。登録済みの食事を編集してください")
  end

  # 写真は画像だけ、PHOTO_MAX_MB まで（スマホのカメラ写真を想定）
  def photo_is_image
    return unless photo.attached?

    errors.add(:photo, :photo_content_type) unless photo.blob.content_type.to_s.start_with?("image/")
    errors.add(:photo, :photo_too_large, count: PHOTO_MAX_MB) if photo.blob.byte_size > PHOTO_MAX_MB.megabytes
  end

  def additional_photos_are_images
    additional_photos.blobs.each do |blob|
      errors.add(:photo, :photo_content_type) unless blob.content_type.to_s.start_with?("image/")
      errors.add(:photo, :photo_too_large, count: PHOTO_MAX_MB) if blob.byte_size > PHOTO_MAX_MB.megabytes
    end
  end

  def photo_count_within_limit
    count = additional_photos.blobs.size + (photo.attached? ? 1 : 0)
    errors.add(:base, "写真は#{MAX_PHOTOS}枚まで登録できます") if count > MAX_PHOTOS
  end
end

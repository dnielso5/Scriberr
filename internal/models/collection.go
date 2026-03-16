package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Collection represents a named group of recordings
type Collection struct {
	ID          string         `json:"id" gorm:"primaryKey;type:varchar(36)"`
	UserID      uint           `json:"user_id" gorm:"not null;index"`
	Name        string         `json:"name" gorm:"type:varchar(255);not null"`
	Description *string        `json:"description,omitempty" gorm:"type:text"`
	Color       string         `json:"color" gorm:"type:varchar(7);not null;default:'#3B82F6'"` // Hex color code
	CreatedAt   time.Time      `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt   time.Time      `json:"updated_at" gorm:"autoUpdateTime"`
	DeletedAt   gorm.DeletedAt `json:"deleted_at,omitempty" gorm:"index" swaggertype:"string"`

	// Combined summary fields — from merging individual summaries (persisted)
	CombinedSummary      *string    `json:"combined_summary,omitempty" gorm:"type:text"`
	CombinedSummaryModel *string    `json:"combined_summary_model,omitempty" gorm:"type:varchar(255)"`
	CombinedSummaryAt    *time.Time `json:"combined_summary_at,omitempty"`

	// Transcript summary fields — from summarizing raw transcripts together (persisted)
	TranscriptSummary      *string    `json:"transcript_summary,omitempty" gorm:"type:text"`
	TranscriptSummaryModel *string    `json:"transcript_summary_model,omitempty" gorm:"type:varchar(255)"`
	TranscriptSummaryAt    *time.Time `json:"transcript_summary_at,omitempty"`

	// Virtual fields (not stored, computed on queries)
	RecordingCount int `json:"recording_count" gorm:"-"`
}

// BeforeCreate sets the ID if not already set
func (c *Collection) BeforeCreate(tx *gorm.DB) error {
	if c.ID == "" {
		c.ID = uuid.New().String()
	}
	// Set default color if empty
	if c.Color == "" {
		c.Color = "#3B82F6"
	}
	return nil
}

// CollectionRecording represents the many-to-many relationship between collections and recordings
type CollectionRecording struct {
	CollectionID string    `json:"collection_id" gorm:"primaryKey;type:varchar(36)"`
	RecordingID  string    `json:"recording_id" gorm:"primaryKey;type:varchar(36)"`
	AddedAt      time.Time `json:"added_at" gorm:"autoCreateTime"`

	// Relationships
	Collection Collection       `json:"collection,omitempty" gorm:"foreignKey:CollectionID;constraint:OnDelete:CASCADE"`
	Recording  TranscriptionJob `json:"recording,omitempty" gorm:"foreignKey:RecordingID;constraint:OnDelete:CASCADE"`
}

// TableName specifies the table name for CollectionRecording
func (CollectionRecording) TableName() string {
	return "collection_recordings"
}

// DefaultCollectionColors provides a set of predefined colors for the UI
var DefaultCollectionColors = []string{
	"#EF4444", // red
	"#F97316", // orange
	"#EAB308", // yellow
	"#22C55E", // green
	"#06B6D4", // cyan
	"#3B82F6", // blue
	"#8B5CF6", // purple
	"#EC4899", // pink
}

package api

import (
	"bufio"
	"context"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"scriberr/internal/llm"
	"scriberr/internal/models"
	"scriberr/pkg/logger"
)

// CreateCollectionRequest is the payload for creating a collection
type CreateCollectionRequest struct {
	Name        string  `json:"name" binding:"required,min=1,max=255"`
	Description *string `json:"description,omitempty"`
	Color       string  `json:"color" binding:"omitempty,hexcolor"`
}

// UpdateCollectionRequest is the payload for updating a collection
type UpdateCollectionRequest struct {
	Name        *string `json:"name,omitempty" binding:"omitempty,min=1,max=255"`
	Description *string `json:"description,omitempty"`
	Color       *string `json:"color,omitempty" binding:"omitempty,hexcolor"`
}

// AddRecordingsRequest is the payload for adding recordings to a collection
type AddRecordingsRequest struct {
	RecordingIDs []string `json:"recording_ids" binding:"required,min=1"`
}

// CollectionResponse is the API response for a collection
type CollectionResponse struct {
	ID                      string     `json:"id"`
	Name                    string     `json:"name"`
	Description             *string    `json:"description,omitempty"`
	Color                   string     `json:"color"`
	RecordingCount          int        `json:"recording_count"`
	CombinedSummary         *string    `json:"combined_summary,omitempty"`
	CombinedSummaryModel    *string    `json:"combined_summary_model,omitempty"`
	CombinedSummaryAt       *time.Time `json:"combined_summary_at,omitempty"`
	TranscriptSummary       *string    `json:"transcript_summary,omitempty"`
	TranscriptSummaryModel  *string    `json:"transcript_summary_model,omitempty"`
	TranscriptSummaryAt     *time.Time `json:"transcript_summary_at,omitempty"`
	CreatedAt               time.Time  `json:"created_at"`
	UpdatedAt               time.Time  `json:"updated_at"`
}

// toCollectionResponse converts a Collection model to API response
func toCollectionResponse(c *models.Collection) CollectionResponse {
	return CollectionResponse{
		ID:                      c.ID,
		Name:                    c.Name,
		Description:             c.Description,
		Color:                   c.Color,
		RecordingCount:          c.RecordingCount,
		CombinedSummary:         c.CombinedSummary,
		TranscriptSummary:       c.TranscriptSummary,
		TranscriptSummaryModel:  c.TranscriptSummaryModel,
		TranscriptSummaryAt:     c.TranscriptSummaryAt,
		CombinedSummaryModel: c.CombinedSummaryModel,
		CombinedSummaryAt:    c.CombinedSummaryAt,
		CreatedAt:            c.CreatedAt,
		UpdatedAt:            c.UpdatedAt,
	}
}

// ListCollections returns all collections for the authenticated user
// @Summary List collections
// @Description Get all collections for the authenticated user
// @Tags collections
// @Produce json
// @Success 200 {array} CollectionResponse
// @Failure 401 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections [get]
func (h *Handler) ListCollections(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collections, err := h.collectionRepo.ListByUserWithCounts(c.Request.Context(), userID.(uint))
	if err != nil {
		logger.Error("Failed to list collections", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to list collections"})
		return
	}

	response := make([]CollectionResponse, len(collections))
	for i, col := range collections {
		response[i] = toCollectionResponse(&col)
	}

	c.JSON(http.StatusOK, response)
}

// CreateCollection creates a new collection
// @Summary Create a collection
// @Description Create a new collection for organizing recordings
// @Tags collections
// @Accept json
// @Produce json
// @Param request body CreateCollectionRequest true "Collection create payload"
// @Success 201 {object} CollectionResponse
// @Failure 400 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 500 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections [post]
func (h *Handler) CreateCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	var req CreateCollectionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Set default color if not provided
	color := req.Color
	if color == "" {
		color = "#3B82F6" // Default blue
	}

	collection := &models.Collection{
		ID:          uuid.New().String(),
		UserID:      userID.(uint),
		Name:        req.Name,
		Description: req.Description,
		Color:       color,
	}

	if err := h.collectionRepo.Create(c.Request.Context(), collection); err != nil {
		logger.Error("Failed to create collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create collection"})
		return
	}

	logger.Info("Collection created", "id", collection.ID, "name", collection.Name, "user_id", userID)
	c.JSON(http.StatusCreated, toCollectionResponse(collection))
}

// GetCollection returns a collection by ID
// @Summary Get a collection
// @Description Get a collection by its ID with recording count
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Success 200 {object} CollectionResponse
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id} [get]
func (h *Handler) GetCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	collection, err := h.collectionRepo.FindByIDWithCount(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	// Verify ownership
	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	c.JSON(http.StatusOK, toCollectionResponse(collection))
}

// UpdateCollection updates a collection
// @Summary Update a collection
// @Description Update a collection's name, description, or color
// @Tags collections
// @Accept json
// @Produce json
// @Param id path string true "Collection ID"
// @Param request body UpdateCollectionRequest true "Collection update payload"
// @Success 200 {object} CollectionResponse
// @Failure 400 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id} [put]
func (h *Handler) UpdateCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	var req UpdateCollectionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	// Verify ownership
	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	// Update fields if provided
	if req.Name != nil {
		collection.Name = *req.Name
	}
	if req.Description != nil {
		collection.Description = req.Description
	}
	if req.Color != nil {
		collection.Color = *req.Color
	}
	collection.UpdatedAt = time.Now()

	if err := h.collectionRepo.Update(c.Request.Context(), collection); err != nil {
		logger.Error("Failed to update collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update collection"})
		return
	}

	// Get updated collection with count
	updatedCollection, _ := h.collectionRepo.FindByIDWithCount(c.Request.Context(), collectionID)
	if updatedCollection == nil {
		updatedCollection = collection
	}

	logger.Info("Collection updated", "id", collection.ID, "name", collection.Name)
	c.JSON(http.StatusOK, toCollectionResponse(updatedCollection))
}

// DeleteCollection deletes a collection
// @Summary Delete a collection
// @Description Delete a collection (does not delete the recordings)
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Success 200 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id} [delete]
func (h *Handler) DeleteCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	// Verify ownership
	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	if err := h.collectionRepo.Delete(c.Request.Context(), collectionID); err != nil {
		logger.Error("Failed to delete collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete collection"})
		return
	}

	logger.Info("Collection deleted", "id", collectionID)
	c.JSON(http.StatusOK, gin.H{"message": "Collection deleted"})
}

// AddRecordingsToCollection adds recordings to a collection
// @Summary Add recordings to a collection
// @Description Add one or more recordings to a collection
// @Tags collections
// @Accept json
// @Produce json
// @Param id path string true "Collection ID"
// @Param request body AddRecordingsRequest true "Recording IDs to add"
// @Success 200 {object} map[string]string
// @Failure 400 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/recordings [post]
func (h *Handler) AddRecordingsToCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	var req AddRecordingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify collection exists and user owns it
	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	// Verify all recordings exist
	for _, recordingID := range req.RecordingIDs {
		_, err := h.jobRepo.FindByID(c.Request.Context(), recordingID)
		if err != nil {
			if err == gorm.ErrRecordNotFound {
				c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found: " + recordingID})
				return
			}
			logger.Error("Failed to verify recording", "error", err, "recording_id", recordingID)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to verify recording"})
			return
		}
	}

	// Add recordings to collection
	if err := h.collectionRepo.AddRecordings(c.Request.Context(), collectionID, req.RecordingIDs); err != nil {
		logger.Error("Failed to add recordings to collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to add recordings to collection"})
		return
	}

	logger.Info("Recordings added to collection", "collection_id", collectionID, "count", len(req.RecordingIDs))
	c.JSON(http.StatusOK, gin.H{"message": "Recordings added to collection", "added_count": len(req.RecordingIDs)})
}

// RemoveRecordingFromCollection removes a recording from a collection
// @Summary Remove a recording from a collection
// @Description Remove a recording from a collection (does not delete the recording)
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Param recordingId path string true "Recording ID"
// @Success 200 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/recordings/{recordingId} [delete]
func (h *Handler) RemoveRecordingFromCollection(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	recordingID := c.Param("recordingId")

	if collectionID == "" || recordingID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID and Recording ID are required"})
		return
	}

	// Verify collection exists and user owns it
	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	if err := h.collectionRepo.RemoveRecording(c.Request.Context(), collectionID, recordingID); err != nil {
		logger.Error("Failed to remove recording from collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to remove recording from collection"})
		return
	}

	logger.Info("Recording removed from collection", "collection_id", collectionID, "recording_id", recordingID)
	c.JSON(http.StatusOK, gin.H{"message": "Recording removed from collection"})
}

// GetCollectionRecordings returns all recordings in a collection
// @Summary Get recordings in a collection
// @Description Get all recordings that belong to a collection
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Success 200 {array} models.TranscriptionJob
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/recordings [get]
func (h *Handler) GetCollectionRecordings(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	// Verify collection exists and user owns it
	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	recordings, err := h.collectionRepo.GetRecordings(c.Request.Context(), collectionID)
	if err != nil {
		logger.Error("Failed to get collection recordings", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection recordings"})
		return
	}

	c.JSON(http.StatusOK, recordings)
}

// GetRecordingCollections returns all collections a recording belongs to
// @Summary Get collections for a recording
// @Description Get all collections that a recording belongs to
// @Tags collections
// @Produce json
// @Param id path string true "Recording/Transcription ID"
// @Success 200 {array} CollectionResponse
// @Failure 401 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/transcription/{id}/collections [get]
func (h *Handler) GetRecordingCollections(c *gin.Context) {
	_, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	recordingID := c.Param("id")
	if recordingID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Recording ID is required"})
		return
	}

	// Verify recording exists
	_, err := h.jobRepo.FindByID(c.Request.Context(), recordingID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Recording not found"})
			return
		}
		logger.Error("Failed to get recording", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get recording"})
		return
	}

	collections, err := h.collectionRepo.GetCollectionsForRecording(c.Request.Context(), recordingID)
	if err != nil {
		logger.Error("Failed to get collections for recording", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collections"})
		return
	}

	response := make([]CollectionResponse, len(collections))
	for i, col := range collections {
		response[i] = toCollectionResponse(&col)
	}

	c.JSON(http.StatusOK, response)
}

// GetCollectionColors returns the default color palette for collections
// @Summary Get collection color palette
// @Description Get the default color palette for collections
// @Tags collections
// @Produce json
// @Success 200 {array} string
// @Router /api/v1/collections/colors [get]
func (h *Handler) GetCollectionColors(c *gin.Context) {
	c.JSON(http.StatusOK, models.DefaultCollectionColors)
}

// CombineCollectionSummariesRequest is the payload for combining summaries
type CombineCollectionSummariesRequest struct {
	Model  string `json:"model" binding:"required"`
	Prompt string `json:"prompt" binding:"required"`
}

// CombineCollectionSummaries streams an LLM-generated combined summary for all recordings in a collection
// @Summary Combine collection summaries
// @Description Generate a combined summary from all recording summaries in a collection, streamed in real-time
// @Tags collections
// @Accept json
// @Produce text/plain
// @Param id path string true "Collection ID"
// @Param request body CombineCollectionSummariesRequest true "Combine request"
// @Success 200 {string} string "Streamed text"
// @Failure 400 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/combine-summaries [post]
func (h *Handler) CombineCollectionSummaries(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	var req CombineCollectionSummariesRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify collection exists and user owns it
	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	// Get LLM service
	svc, provider, err := h.getLLMService(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	logger.Info("Starting collection summary combine",
		"collection_id", collectionID,
		"provider", provider,
		"model", req.Model,
	)

	// Prepare chat messages
	messages := []llm.ChatMessage{{Role: "user", Content: req.Prompt}}

	// Stream response
	c.Header("Content-Type", "text/plain; charset=utf-8")
	c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
	c.Header("Connection", "keep-alive")
	c.Header("Transfer-Encoding", "chunked")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)

	ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Minute)
	defer cancel()

	contentChan, errChan := svc.ChatCompletionStream(ctx, req.Model, messages, 0.0)
	flusher, _ := c.Writer.(http.Flusher)
	writer := bufio.NewWriter(c.Writer)

	finalText := ""

	for {
		select {
		case chunk, ok := <-contentChan:
			if !ok {
				writer.Flush()
				if flusher != nil {
					flusher.Flush()
				}
				// Persist combined summary to collection
				if finalText != "" {
					if err := h.collectionRepo.UpdateCombinedSummary(context.Background(), collectionID, finalText, req.Model); err != nil {
						logger.Error("Failed to persist combined summary", "collection_id", collectionID, "error", err)
					}
				}
				logger.Info("Collection summary combine complete", "collection_id", collectionID, "bytes", len(finalText))
				return
			}
			finalText += chunk
			_, _ = writer.WriteString(chunk)
			writer.Flush()
			if flusher != nil {
				flusher.Flush()
			}
		case err := <-errChan:
			if err != nil {
				logger.Error("Collection summary combine error", "collection_id", collectionID, "error", err)
				// Try non-streaming fallback
				errStr := err.Error()
				if strings.Contains(errStr, "\"param\": \"stream\"") || strings.Contains(errStr, "unsupported_value") || strings.Contains(errStr, "must be verified to stream") {
					resp, err2 := svc.ChatCompletion(c.Request.Context(), req.Model, messages, 0.0)
					if err2 == nil && resp != nil && len(resp.Choices) > 0 {
						content := resp.Choices[0].Message.Content
						_, _ = writer.WriteString(content)
						writer.Flush()
						if flusher != nil {
							flusher.Flush()
						}
						finalText += content
					}
				}
			}
			// Persist whatever we have
			if finalText != "" {
				_ = h.collectionRepo.UpdateCombinedSummary(context.Background(), collectionID, finalText, req.Model)
			}
			return
		case <-ctx.Done():
			if finalText != "" {
				_ = h.collectionRepo.UpdateCombinedSummary(context.Background(), collectionID, finalText, req.Model)
			}
			return
		}
	}
}

// GetCollectionCombinedSummary returns the saved combined summary for a collection
// @Summary Get combined summary
// @Description Get the saved combined summary for a collection
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Success 200 {object} map[string]interface{}
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/combined-summary [get]
func (h *Handler) GetCollectionCombinedSummary(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"collection_id": collectionID,
		"content":       collection.CombinedSummary,
		"model":         collection.CombinedSummaryModel,
		"generated_at":  collection.CombinedSummaryAt,
	})
}

// SummarizeCollectionTranscriptsRequest is the payload for summarizing raw transcripts
type SummarizeCollectionTranscriptsRequest struct {
	Model        string   `json:"model" binding:"required"`
	Prompt       string   `json:"prompt" binding:"required"`
	RecordingIDs []string `json:"recording_ids" binding:"required,min=1"`
}

// SummarizeCollectionTranscripts streams an LLM-generated summary from raw transcripts
// @Summary Summarize collection transcripts
// @Description Generate a summary from selected raw transcripts in a collection, streamed in real-time
// @Tags collections
// @Accept json
// @Produce text/plain
// @Param id path string true "Collection ID"
// @Param request body SummarizeCollectionTranscriptsRequest true "Summarize request"
// @Success 200 {string} string "Streamed text"
// @Failure 400 {object} map[string]string
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/summarize-transcripts [post]
func (h *Handler) SummarizeCollectionTranscripts(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	var req SummarizeCollectionTranscriptsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Verify collection exists and user owns it
	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		logger.Error("Failed to get collection", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	// Fetch transcripts for the selected recordings
	var transcriptParts []string
	for _, recordingID := range req.RecordingIDs {
		job, err := h.jobRepo.FindByID(c.Request.Context(), recordingID)
		if err != nil {
			logger.Warn("Failed to fetch recording for transcript summary", "recording_id", recordingID, "error", err)
			continue
		}
		if job.Transcript != nil && *job.Transcript != "" {
			title := "Untitled"
			if job.Title != nil && *job.Title != "" {
				title = *job.Title
			}
			transcriptParts = append(transcriptParts, "### "+title+"\n\n"+*job.Transcript)
		}
	}

	if len(transcriptParts) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No transcripts found for the selected recordings"})
		return
	}

	// Build the full prompt: transcripts + user instructions
	allTranscripts := strings.Join(transcriptParts, "\n\n---\n\n")
	fullPrompt := allTranscripts + "\n\n---\n\n" + req.Prompt

	// Get LLM service
	svc, provider, err := h.getLLMService(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	logger.Info("Starting collection transcript summarization",
		"collection_id", collectionID,
		"provider", provider,
		"model", req.Model,
		"recording_count", len(req.RecordingIDs),
		"transcript_count", len(transcriptParts),
		"content_len", len(fullPrompt),
	)

	messages := []llm.ChatMessage{{Role: "user", Content: fullPrompt}}

	// Stream response
	c.Header("Content-Type", "text/plain; charset=utf-8")
	c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
	c.Header("Connection", "keep-alive")
	c.Header("Transfer-Encoding", "chunked")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)

	ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Minute)
	defer cancel()

	contentChan, errChan := svc.ChatCompletionStream(ctx, req.Model, messages, 0.0)
	flusher, _ := c.Writer.(http.Flusher)
	writer := bufio.NewWriter(c.Writer)

	finalText := ""

	for {
		select {
		case chunk, ok := <-contentChan:
			if !ok {
				writer.Flush()
				if flusher != nil {
					flusher.Flush()
				}
				// Persist transcript summary to collection
				if finalText != "" {
					if err := h.collectionRepo.UpdateTranscriptSummary(context.Background(), collectionID, finalText, req.Model); err != nil {
						logger.Error("Failed to persist transcript summary", "collection_id", collectionID, "error", err)
					}
				}
				logger.Info("Collection transcript summarization complete", "collection_id", collectionID, "bytes", len(finalText))
				return
			}
			finalText += chunk
			_, _ = writer.WriteString(chunk)
			writer.Flush()
			if flusher != nil {
				flusher.Flush()
			}
		case err := <-errChan:
			if err != nil {
				logger.Error("Collection transcript summarization error", "collection_id", collectionID, "error", err)
				errStr := err.Error()
				if strings.Contains(errStr, "\"param\": \"stream\"") || strings.Contains(errStr, "unsupported_value") || strings.Contains(errStr, "must be verified to stream") {
					resp, err2 := svc.ChatCompletion(c.Request.Context(), req.Model, messages, 0.0)
					if err2 == nil && resp != nil && len(resp.Choices) > 0 {
						content := resp.Choices[0].Message.Content
						_, _ = writer.WriteString(content)
						writer.Flush()
						if flusher != nil {
							flusher.Flush()
						}
						finalText += content
					}
				}
			}
			if finalText != "" {
				_ = h.collectionRepo.UpdateTranscriptSummary(context.Background(), collectionID, finalText, req.Model)
			}
			return
		case <-ctx.Done():
			if finalText != "" {
				_ = h.collectionRepo.UpdateTranscriptSummary(context.Background(), collectionID, finalText, req.Model)
			}
			return
		}
	}
}

// GetCollectionTranscriptSummary returns the saved transcript summary for a collection
// @Summary Get transcript summary
// @Description Get the saved transcript summary for a collection
// @Tags collections
// @Produce json
// @Param id path string true "Collection ID"
// @Success 200 {object} map[string]interface{}
// @Failure 401 {object} map[string]string
// @Failure 403 {object} map[string]string
// @Failure 404 {object} map[string]string
// @Security ApiKeyAuth
// @Security BearerAuth
// @Router /api/v1/collections/{id}/transcript-summary [get]
func (h *Handler) GetCollectionTranscriptSummary(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return
	}

	collectionID := c.Param("id")
	if collectionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Collection ID is required"})
		return
	}

	collection, err := h.collectionRepo.FindByID(c.Request.Context(), collectionID)
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			c.JSON(http.StatusNotFound, gin.H{"error": "Collection not found"})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to get collection"})
		return
	}

	if collection.UserID != userID.(uint) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Access denied"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"collection_id": collectionID,
		"content":       collection.TranscriptSummary,
		"model":         collection.TranscriptSummaryModel,
		"generated_at":  collection.TranscriptSummaryAt,
	})
}
